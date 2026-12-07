# Lab 4 live capture: what was done, issues, and status

Run log for following `LIVE_CAPTURE.md` on Justlyn's laptop (Ubuntu 26.04.1, kernel 7.0, Docker 29.1.3, Java 21 Temurin).
Capture and CICFlowMeter done on 2026-12-02. Notes written 2026-12-06.

## Summary

| Step (LIVE_CAPTURE.md) | Status |
|---|---|
| 1. Start the stack (`docker compose up -d --build`) | Done, after fixing issue 3 (host firewall) |
| 1. Capture normal traffic with Wireshark | Done: `lab4_live.pcap` |
| 1. Check the capture | Done (capinfos + Python; tshark blocked, issue 4) |
| 2. CICFlowMeter | Done: `cfm_out/lab4_live.pcap_Flow.csv` (625 flows) |
| 3. Classify in the kernel (`run.sh`) | **Not run yet** |
| 4. Read the results | **Not run yet** |

## What was done

### 1. Start the stack
```bash
cd "Lab 4"
docker compose up -d --build
docker compose logs -f client
```
At first every client request failed with `wget: download timed out` / `FAIL`. Fixed with issue 3 below; after that every line showed `OK`.

### 2. Capture with Wireshark (GUI)
- Front bridge (client <-> IDS, 172.28.1.0/24): **`br-97c35e8dc0fc`** (`lab4_front`).
  Other bridges: `br-068fc257310b` = back (servers), `br-4ad524cebdf4` = mgmt, the three DOWN `br-…` are other projects.
  The id changes if the networks are recreated (`docker compose down`), so look it up again with:
  `BR=br-$(docker network inspect lab4_front -f '{{.Id}}' | cut -c1-12); echo "$BR"`
- Wireshark: select the `br-…` interface, capture filter `net 172.28.1.0/24`, Start, wait, Stop,
  File > Save As > type **Wireshark/tcpdump - pcap**.
- Saved as `Lab 4/lab4_live.pcap` (the guide uses `~/lab4_live.pcap`; the location doesn't matter).

### 3. Check the capture
| Check | Result |
|---|---|
| File type | Wireshark/tcpdump - pcap (classic pcap, as CICFlowMeter needs) |
| Packets | 4,029 |
| Duration | ~171 s (guide says 60 s; longer is fine, just more flows) |
| Traffic | 172.28.1.20 (client) <-> 172.28.2.10 (nginx) and 172.28.2.11 (apache), TCP |
| Connections | 340 TCP SYNs, 340 `GET /` requests: normal traffic only (no attack tools, slide 8) |
| Other | 8 UDP multicast packets from the bridge gateway 172.28.1.1 to 239.255.255.250 (SSDP noise, harmless) |

### 4. CICFlowMeter
The guide says the tool "is provided later". The Java CICFlowMeter V4 from Lab 2 was used instead
(`lab_2/CICFlowMeter`, already built: `build/distributions/CICFlowMeter-4.0.zip`).

```bash
cd "/home/jkj/Documents/Studies/Semester_2/Sec_Insider_1/Lab 4"
CFM=/home/jkj/Documents/Studies/Semester_2/Sec_Insider_1/lab_2/CICFlowMeter
unzip -qo "$CFM/build/distributions/CICFlowMeter-4.0.zip" -d ~/cfm      # once; prints a "zip bomb" warning (issue 5)
mkdir -p cfm_in cfm_out && cp lab4_live.pcap cfm_in/
java -Djava.library.path=$CFM/jnetpcap/linux/jnetpcap-1.4.r1425 \
     -cp "$HOME/cfm/CICFlowMeter-4.0/lib/*" cic.cs.unb.ca.ifm.Cmd cfm_in cfm_out
```

Output: `Packet stats: Total=4029, Valid=4029, Discarded=0`, `Completed!`

Result `cfm_out/lab4_live.pcap_Flow.csv`:
- 625 flow rows + header.
- Every Label is `NeedManualLabel` (as the guide requires).
- All kernel feature columns are present (V4 names): `Total Fwd Packet`, `Total Length of Fwd Packet`,
  `Fwd Packet Length Max/Min/Mean/Std`, `Fwd IAT Total/Mean/Std/Max/Min`, `Fwd Act Data Pkts`.

### 5. Next (not done yet)
```bash
cd "/home/jkj/Documents/Studies/Semester_2/Sec_Insider_1/Lab 4"
bash run.sh cfm_out/lab4_live.pcap_Flow.csv          # or: bash run.sh --quick ...
column -s, -t < outputs/live_csv/lab4_live_ALL.csv | head -25
python3 -m json.tool outputs/live_csv/lab4_live_ALL_summary.json
```
Expect `kernel_python_agreement` = 1.0 and no Malicious verdicts (any Malicious = false positive / domain shift).
Note: `run.sh` names the output after the CSV or a `--name`; check that the files above match what it prints.

## Issues faced

| # | Issue | Cause | Fix used | Needs addressing? |
|---|---|---|---|---|
| 1 | Only `LIVE_CAPTURE.md` was in `Lab 4/` at first | Code not yet copied from teammate | Teammate's code added to `Lab 4/` | No (resolved) |
| 2 | `wireshark: command not found` | Wireshark not installed | `sudo apt install wireshark tshark`, answered Yes to non-superuser capture, `sudo usermod -aG wireshark $USER` | No (resolved) |
| 3 | Client: `wget: download timed out` / `FAIL` for every request | Host has `br_netfilter` loaded with `net.bridge.bridge-nf-call-iptables=1`, so bridged traffic goes through host iptables. Docker 29 adds raw-table rules like `-d 172.28.2.10 ! -i br-068fc257310b -j DROP`. The client's packet to 172.28.2.10 arrives on the **front** bridge (going to the IDS gateway), so the host drops it before the IDS sees it. IDS itself was fine (IDS -> nginx 200, forwarding and NAT on). | `sudo sysctl -w net.bridge.bridge-nf-call-iptables=0` then `docker compose restart client` | **Yes: comes back after every reboot.** Already back to `1` after the reboot on 2026-12-05. Run the sysctl again before `docker compose up`. Teammate's machine did not have this. Worth adding to `LIVE_CAPTURE.md` / README as a host prerequisite. Not made permanent on purpose in case something else on the laptop needs it. |
| 4 | Wireshark showed no `br-…` interfaces | User added to `wireshark` group, but the login session predated it, so `dumpcap` was not allowed | `sg wireshark -c wireshark &` (or log out/in). After the reboot the group is active. | No (resolved) |
| 5 | `tshark` / `capinfos` couldn't read files under `Documents/` ("You don't have permission to read the file") although permissions are fine | Probably an AppArmor restriction on tshark | Checked the capture with `capinfos` and a small Python script; the Wireshark GUI opens the file normally | Minor. If tshark is needed, copy the pcap to `~/` first. Not needed for the pipeline. |
| 6 | Lab 2 `cfm` start script failed: `UnsatisfiedLinkError … NativeLibrary.dlopen`; `unzip` warned "invalid zip file with overlapped components (possible zip bomb)" | The distribution zip has duplicate entries, so `lib/native/` (the jnetpcap `.so`) didn't extract | Ran Java directly with `-Djava.library.path=` pointing at `lab_2/CICFlowMeter/jnetpcap/linux/jnetpcap-1.4.r1425` | No: workaround works. The command in `LIVE_CAPTURE.md` section 2 (`./cfm …`) won't work as written on this laptop; use the command above. |
| 7 | Guide says CICFlowMeter "is provided later" | Course tool not released yet | Used the Lab 2 build (same Java V4 tool) | **Check:** if the course hands out its own CICFlowMeter, rerun with it to be safe. IAT columns must be in microseconds (the Lab 2 build already gave V4 output; no unit check was done). |
| 8 | Capture was ~171 s, not 60 s | Wireshark stopped by hand | None | No |

## Files produced
- `Lab 4/lab4_live.pcap`: capture (4,029 packets, ~632 kB)
- `Lab 4/cfm_in/lab4_live.pcap`: copy for CICFlowMeter
- `Lab 4/cfm_out/lab4_live.pcap_Flow.csv`: 625 flows, input for `run.sh`

## Before running again (checklist)
1. `sudo sysctl -w net.bridge.bridge-nf-call-iptables=0` (issue 3; needed after every reboot)
2. `docker compose up -d --build` and check `docker compose logs -f client` shows `OK`
3. Look up the front bridge id again if the networks were recreated
4. Capture, save as pcap, run CICFlowMeter, then `bash run.sh cfm_out/<name>.pcap_Flow.csv`
