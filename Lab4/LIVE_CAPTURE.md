# Live capture: Wireshark pcap -> CICFlowMeter -> kernel classification

Status: **run end to end** (capture and CICFlowMeter on 2026-12-02, kernel classification on 2026-12-06): 4,029 packets, 625 flows, all 625 Normal for DT, XGB and ALL, kernel == Python on every row (`outputs/live_csv/lab4_live_*`). Issues and fixes: `LIVE_CAPTURE_RUN_NOTES.md`; report: Section "Live capture through CICFlowMeter". Commands run from `Lab4/` unless noted. `[sudo]` marks commands that need root on the host.

## Purpose and pipeline

You capture normal traffic (Lab-4 slide 8: no attack tools), convert the pcap to a flow CSV with CICFlowMeter, and classify every flow with the Decision Tree and XGBoost **inside the kernel**.

```
Wireshark/dumpcap pcap -> editcap -F pcap -> CICFlowMeter V4 (x_Flow.csv)
  -> 10 kernel features (floor(value * scale), CLAUDE.md 5.1/5.2)
  -> classify_test XDP program in the IDS image (BPF_PROG_TEST_RUN, 1,024 flows per run)
  -> DT / XGB / ALL verdicts (outputs/live_csv/<name>_ALL.csv + summary.json)
```

## 0. Host prerequisite (after every reboot)

Docker 29 plus the host module `br_netfilter` (`net.bridge.bridge-nf-call-iptables=1`) makes the host drop the client's routed packets on the front bridge before the IDS (every `wget` times out). Turn it off, then (re)start the client:

```bash
sudo sysctl -w net.bridge.bridge-nf-call-iptables=0     # [sudo]; the value returns to 1 after a reboot
docker compose restart client                           # if the stack is already up
```

Wireshark needs membership of the `wireshark` group (new login, or `sg wireshark -c wireshark`). `tshark`/`capinfos` may be denied by AppArmor for files under `Documents/`: copy the pcap to `~/` first, or check it with the Wireshark GUI/Python.

## 1. Capture normal traffic

Start the stack (client generates normal HTTP to nginx and apache):

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f client        # Ctrl-C to leave; lines show OK
```

Find the front bridge (client <-> IDS, 172.28.1.0/24):

```bash
BR=br-$(docker network inspect lab4_front -f '{{.Id}}' | cut -c1-12); echo "$BR"
ip -br link | grep "$BR"
tshark -D | grep "$BR"
```

Optional extra traffic while capturing:

```bash
docker compose exec client wget -q -O /dev/null http://172.28.2.10/
docker compose exec client wget -q -O /dev/null http://172.28.2.11/
```

Capture 60 s with dumpcap `[sudo]`:

```bash
sudo dumpcap -i "$BR" -f "net 172.28.1.0/24" -a duration:60 -w ~/lab4_live.pcapng
sudo chown "$USER" ~/lab4_live.pcapng
```

Wireshark GUI instead: select `$BR`, Capture Options -> capture filter `net 172.28.1.0/24`, Start, wait, Stop, File > Save As > "Wireshark/tcpdump - pcap" (or save pcapng and convert below).

Alternative: capture inside the IDS network namespace on `ext0` `[sudo]` (the IDS image has no tcpdump; this runs the host's tcpdump in the container namespace). Generic XDP runs before the taps, so dropped frames never show up (nothing is dropped on normal traffic):

```bash
sudo nsenter --target "$(docker inspect -f '{{.State.Pid}}' "$(docker compose ps -q ids)")" --net \
    timeout 60 tcpdump -ni ext0 -w ~/lab4_live.pcap
```

Convert (CICFlowMeter needs classic pcap, not pcapng) and check:

```bash
editcap -F pcap ~/lab4_live.pcapng ~/lab4_live.pcap
capinfos ~/lab4_live.pcap
tshark -r ~/lab4_live.pcap -q -z conv,tcp | head
```

## 2. CICFlowMeter

The course tool had not been provided, so the Java CICFlowMeter V4 build from Lab 2 was used. `$CFM` is the path of that build (contains `build/distributions/CICFlowMeter-4.0.zip` and `jnetpcap/linux/jnetpcap-1.4.r1425`). Its start script failed here (the zip has duplicate entries, so `lib/native` is not extracted), hence Java is called directly with `-Djava.library.path`:

```bash
CFM=/path/to/CICFlowMeter
unzip -qo "$CFM/build/distributions/CICFlowMeter-4.0.zip" -d ~/cfm      # once; a "zip bomb" warning is harmless
mkdir -p cfm_in cfm_out && cp ~/lab4_live.pcap cfm_in/
java -Djava.library.path="$CFM/jnetpcap/linux/jnetpcap-1.4.r1425" \
     -cp "$HOME/cfm/CICFlowMeter-4.0/lib/*" cic.cs.unb.ca.ifm.Cmd cfm_in cfm_out
# prints "Packet stats: Total=4029, Valid=4029, Discarded=0"; output: cfm_out/lab4_live.pcap_Flow.csv
```

If the course hands out its own CICFlowMeter, rerun with it. Requirements: Label stays `NeedManualLabel`; IAT columns in **microseconds** (as in the training data). Verify the output has the columns the kernel needs:

```bash
CSV=cfm_out/lab4_live.pcap_Flow.csv
head -1 "$CSV" | tr ',' '\n' | grep -n -E 'Total Fwd Packet|Total Length of Fwd Packet|Fwd Packet Length|Fwd IAT|Fwd Act Data'
wc -l "$CSV"
```

Both naming schemes are accepted (Friday CSV names and V4 names such as `Total Fwd Packet`, `Fwd Act Data Pkts`). A missing feature column stops the run with an error naming it. Rows with empty, NaN or infinite feature values are skipped and counted.

## 3. Classify in the kernel

Whole pipeline (**retrains first and needs the real Friday CSV**, which is a git-lfs pointer until `git lfs pull`; therefore not used for the recorded run; a relative CSV path is resolved from the directory you run it in):

```bash
bash run.sh "$CSV"
bash run.sh --quick "$CSV"       # fixture-trained models (models_quick/), output in outputs_quick/
```

Standalone (**the way used for the recorded run**: models already trained in `models/`, used unchanged; image built first; no sudo):

```bash
docker compose build ids
for M in DT XGB ALL; do
docker run --rm --privileged -e LAB4_UID="$(id -u)" -e LAB4_GID="$(id -g)" \
  -v "$PWD/models:/lab4/models:ro" -v "$PWD/outputs:/lab4/outputs" -v "$CSV:/data/input.csv:ro" \
  lab4-ids:latest python3 script/csv_kernel.py --csv /data/input.csv --name lab4_live --model "$M"
done
```

Docker runs without sudo (your user is in the `docker` group). Fixture smoke test: `bash run.sh --quick tests/fixtures/live_cicflowmeter.csv`.

## 4. Read the results

```bash
column -s, -t < outputs/live_csv/lab4_live_ALL.csv | head -25
python3 -m json.tool outputs/live_csv/lab4_live_ALL_summary.json
grep -c ',Malicious,' outputs/live_csv/lab4_live_ALL.csv     # rows with DT/XGB/final Malicious
```

Output columns: Src IP, Src Port, Dst IP, Dst Port, Timestamp, DT, XGB, Result, Label. `Result` follows `--model` (ALL = Malicious only if DT and XGB agree). The summary lists rows read/classified/skipped, counts per model, the sha256 of the input and `kernel_python_agreement` (must be 1.0; the Python integer model re-checks every kernel answer). Confusion matrices appear only if every Label is BENIGN or DDoS (e.g. the Friday CSV, whose rows include the training data, so those are not held-out scores).

Cleanup:

```bash
docker compose down
rm -f ~/lab4_live.pcapng ~/lab4_live.pcap
```

## 5. Limits

- Only the shared classify code (`classify()`/tree walk, same as `xdp_ids`) runs on this path. The in-kernel flowmeter (`flows` map) and the blocklist are **not** exercised, because CICFlowMeter already computed the features; nothing is dropped.
- CICFlowMeter's forward direction and flow timeout differ from the in-kernel flowmeter, so features can differ for the same traffic.
- Domain shift (CLAUDE.md 9): the models learned the 2017 testbed. Expect no Malicious verdict on normal traffic; a Malicious verdict is a false positive or shift.
- Recorded run: the capture had 340 TCP connections (normal HTTP only), which CICFlowMeter V4 split into 625 flows (the client's last ACK after a FIN opens a new one-packet flow); all were classified Normal. CICFlowMeter's IAT columns were checked to be in microseconds.
