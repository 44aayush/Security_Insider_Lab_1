# Lab 4: DDoS defense with eBPF/XDP (detection and blocking inside the Linux kernel)

This lab builds a small "network guard" that spots a DDoS attack and blocks the attacker, all inside the Linux kernel, using one XDP program that we wrote.

> [!IMPORTANT]
> **Do this once after every reboot, before starting Docker:**
> ```bash
> sudo sysctl -w net.bridge.bridge-nf-call-iptables=0
> ```
> **Why:** if the Linux module `br_netfilter` is loaded, the computer's own firewall silently drops the test client's web requests before they reach our IDS, so every request times out.
>
> **How to check:** run `sysctl net.bridge.bridge-nf-call-iptables`. It should print `... = 0`. If it says `No such file or directory`, `br_netfilter` is not loaded and you need nothing.
>
> **It resets after a reboot**, so repeat it each time. `run.sh` prints a warning if the setting is still 1.

## In plain words

- **The problem.** A DDoS attack floods a web server with so many requests that normal users cannot get through. We want to spot such traffic and stop it quickly.
- **What we built.** One small program that runs inside the Linux kernel (XDP) at the very first point where network packets arrive. It watches each connection, asks two small machine-learning models "is this an attack?", and blocks the sender of an attack for 60 seconds.
- **How it is tested.** Everything runs in Docker containers: a client sends normal web requests through our guard to an Nginx and an Apache web server. No attack tools are used. Attacks are shown by replaying recorded attack rows from a public dataset, and the blocking is shown with a test model that always says "Malicious".
- **What came out.** On held-out test data both models are right more than 99.8 % of the time. The kernel gives the same answers as the Python version of the models. Normal live traffic is never blocked.

### Words used here

| Word | Meaning |
|---|---|
| DDoS | Distributed Denial of Service: many machines flood a service so real users cannot use it. |
| Flow | All packets of one connection (same sender, receiver, ports and protocol), counted and measured together. |
| Classifier | A model that puts a flow into a class. Here: Normal or Malicious. |
| Decision Tree (DT) | A model that is a chain of yes/no questions such as "is the biggest packet larger than a certain size?". |
| XGBoost (XGB) | A model made of many small decision trees whose votes are added up. We use 20 trees. |
| XDP / eBPF | eBPF lets you run small, safety-checked programs inside the Linux kernel. XDP is the hook where such a program sees each packet first, before the rest of the system. |
| Kernel | The core of the operating system. Code that runs there is very fast. |
| Docker container | A lightweight, isolated mini-computer started from an image. We use several so the lab never touches your real network. |
| IDS | Intrusion Detection System: the guard that looks at traffic. Ours also blocks, so it is strictly an IPS, but we say IDS. |
| Gateway | A machine that sits between two networks and passes traffic through. Our IDS container sits between the client and the web servers. |

## What's in this folder

| Path | What it is (plain words) |
|---|---|
| `run.sh` | One command that does everything: train, test, build, start the containers. |
| `docker-compose.yml`, `docker/` | Recipe for the containers (IDS, client, Nginx, Apache, pinger) and the Task 4 check script. |
| `xdp/` | The C source of the XDP program that runs in the kernel. |
| `script/` | Python code: training, model export, the command-line agent (`agent.py`), the web page server (`webui.py`), CSV classification (`csv_kernel.py`). |
| `web/` | The web page for Task 3. |
| `xdp_tools/` | Task 1: a safe demo of the `xdp-filter` and `xdpdump` tools. |
| `models/` | The trained models in the form the kernel loads. |
| `outputs/` | Saved results: metrics, kernel timings, live runs, checks. |
| `tests/` | Automatic tests, including the fixture files for the demos. |
| `cfm_in/`, `cfm_out/` | Optional live-capture example: the recorded packets and the flow table made from them. |
| `report/` | The written report and the presentation slides. |
| `Friday-WorkingHours-Afternoon-DDos.csv` | The dataset (CIC-IDS2017, Friday afternoon). Stored with git-lfs. |
| `Lab-4.pptx` | The lab specification. |

## How it works

```
 client  ->  IDS gateway  ->  nginx / apache
(normal       (one XDP program in the kernel:
 web           1 capture   see every packet first
 requests)     2 flowmeter count packets and sizes per connection
               3 classify  Decision Tree and/or XGBoost, integer math
               4 filter    Malicious -> block the sender for 60 s)

 You, in a browser on the host: web UI on a separate management network
```

- **One program does the whole cycle.** The XDP program captures each packet, updates a per-connection record (the flowmeter), classifies the connection when it ends (or after 8, 16, 32 ... packets for long ones), and drops all packets from a sender judged Malicious. The blocked sender stays blocked for 60 seconds. The filter drops every IPv4 packet of a blocked sender, whatever the protocol (TCP, UDP, ping/ICMP) and including fragments. Non-IPv4 traffic (ARP, IPv6) is never filtered.
- **The models live in kernel maps.** The trees are stored as tables ("maps") the program reads. Kernels cannot use decimals, so all thresholds are whole numbers and all math is integer math.
- **Docker layout.** The client (172.28.1.20) talks to the web servers (Nginx 172.28.2.10, Apache 172.28.2.11) only through the IDS container, which forwards traffic. A third network (172.28.0.0/24) carries the web UI, so looking at the UI never touches the guarded path.
- **Only 10 "forward" features.** XDP only sees packets arriving, so it can only measure the client-to-server direction: packet counts, byte totals, packet sizes and gaps between packets. Server replies are invisible to it, so every reply-based feature of the dataset is left out. Two shortcut features (destination port and initial window size) are also left out, because they would flag every normal request to port 80.
- **ALL mode.** With `--model ALL` both models run in the kernel and a flow counts as Malicious only if **both** agree. This avoids blocking good traffic by mistake.
- **No attack tools.** The lab rules forbid them. Instead: (1) the demo can replay recorded rows (half normal, half DDoS) from the dataset through the real kernel program, and (2) a stub model that always says "Malicious" shows the blocking on normal traffic.

## Before you start

Open a terminal (Ubuntu: **Ctrl+Alt+T**). Run all commands from the `Lab4` folder, for example `cd Security_Insider_Lab_1/Lab4`.

| Need | Check with | You should see |
|---|---|---|
| Linux (Ubuntu or Debian) | `uname -s` | `Linux` |
| Linux kernel 5.17 or newer | `uname -r` | a version such as `6.8.0` (5.17 or higher) |
| Docker Engine 28.1 or newer, with the Compose plugin | `docker --version && docker compose version` | two version lines, Docker 28.1 or higher |
| Your user may use Docker without sudo | `docker run --rm hello-world` | "Hello from Docker!" (if not: `sudo usermod -aG docker $USER`, then log out and in) |
| uv (Python manager, installs Python 3.12) | `uv --version` | a version number |
| git-lfs (the dataset is a large file) | `git lfs version` | a version number |
| Optional: make, clang, libbpf-dev (only to build the XDP object on the host; `run.sh` skips this step without clang, because the IDS image builds it anyway) | `make --version; clang --version; ls /usr/include/bpf/bpf_helpers.h` | versions and the header path |
| Task 1 only: xdp-tools | see `xdp_tools/README.md` | |

Install what is missing (Debian/Ubuntu) and uv:

```bash
sudo apt-get install -y git-lfs make clang libbpf-dev tcpdump python3
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Get the dataset (it is stored with git-lfs; without this step `run.sh` stops):

```bash
git lfs pull
ls -lh Friday-WorkingHours-Afternoon-DDos.csv
```

You should see a file of about 77 MB. If it is a few hundred bytes, it is still a "pointer" and `git lfs pull` did not work.

> [!WARNING]
> Also do **Step 0** (the `sysctl` command at the top) before the first `docker compose up` or `bash run.sh`.

## Run it

### Quick path (one command)

```bash
sudo sysctl -w net.bridge.bridge-nf-call-iptables=0   # Step 0, once after every reboot
bash run.sh --quick     # small test data, a few minutes, writes ONLY to outputs_quick/ and models_quick/
bash run.sh             # the full dataset, writes to outputs/ and models/ (and refreshes outputs/kernel/)
```

`run.sh` checks the dataset, creates the Python environment, trains the two models, runs the unit tests, builds the kernel program and the IDS image, runs the kernel tests, classifies a CSV inside the kernel, starts all containers, runs the Task 4 check and a 10-second agent run. It ends by printing the web UI address. It sets `LAB4_UID` and `LAB4_GID` so files made by the privileged container belong to you.

You should see `RESULT: all checks PASSED` during step 8 and the UI address at the end. **The containers stay running.** Stop them with `docker compose down`. Task 1 needs sudo and is separate (Step 2 below).

`--quick` does not need the large dataset, and it never touches `outputs/` or `models/`: the Docker stack mounts and the Task 4 log also go to `outputs_quick/` and `models_quick/`. Only the full run refreshes the kernel test evidence in `outputs/kernel/`.

You can also hand it a flow CSV: `bash run.sh [--quick] path/to/x_Flow.csv` classifies that file in the kernel (see the optional live-capture section).

### Step by step

Use these steps if you want to see each part on its own.

**Step 1. Python environment, training and unit tests.** Creates the environment, trains both models on the dataset and writes them to `models/`, then runs the tests that need no root rights. A few minutes.

```bash
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python script/train.py
.venv/bin/pytest -m "not kernel and not docker" -q
```

You should see `models/kernel_model.json` and `outputs/metrics/` created and pytest ending with `passed`. For a quicker run add `e2e` to the exclusions: `-m "not e2e and not kernel and not docker"`. A plain `pytest` (no `-m`) runs only the fast unit tests; the e2e, kernel and docker tests need `-m e2e`, `-m kernel` or `-m docker`.

**Step 2. Task 1: the xdp-tools demo (needs sudo).** Install xdp-tools first (see `xdp_tools/README.md`), then run the safe sandbox demo. About 1 minute.

```bash
mkdir -p xdp_tools/logs
sudo bash xdp_tools/task1_demo.sh 2>&1 | tee xdp_tools/logs/task1_demo.log
ip netns list
```

You should see 10 numbered sections and no `lab4t1` in the last list. The details are in `xdp_tools/README.md`.

**Step 3. Build the kernel program and the IDS image, run the kernel tests.** Compiles the XDP program, builds the IDS image and runs the tests that load the program into the kernel (inside a container, no sudo).

```bash
export LAB4_UID=$(id -u) LAB4_GID=$(id -g)     # repeat in every new terminal
make -C xdp                                    # optional, needs clang; the Docker image builds the object anyway
docker compose build ids
docker run --rm --privileged -v "$PWD/models:/lab4/models:ro" lab4-ids:latest \
  python3 -m pytest tests/test_kernel.py -m kernel -q
```

You should see the build finish and the kernel tests end with `33 passed`.

**Step 0 again: the sysctl command.** Right before the first `docker compose up`, run:

```bash
sudo sysctl -w net.bridge.bridge-nf-call-iptables=0
```

**Step 4. Task 4: the containers (Nginx, Apache, ping).** Starts all five containers and checks that the pinger can reach both web servers by name and by address, and that both answer web requests. About 1 minute.

```bash
docker compose up -d
sleep 5
docker compose ps
bash docker/task4_check.sh
```

You should see five services "Up" and the last line `RESULT: all checks PASSED`. The log is also saved in `outputs/task4/task4_check.log`. Leave the containers running for the next steps.

**Step 5. Task 2: the command-line agent.** The client container sends steady normal traffic. The agent attaches the XDP program for 30 seconds and prints one JSON line per classified flow, then a summary. Run it once per model.

```bash
docker compose exec ids python3 script/agent.py --iface ext0 --model DT  --timespan 30
docker compose exec ids python3 script/agent.py --iface ext0 --model XGB --timespan 30
docker compose exec ids python3 script/agent.py --iface ext0 --model ALL --timespan 30
```

You should see lines with `Normal`, then a summary with 0 Malicious flows and 0 drops. Results are saved to `outputs/realtime/`. Other options: `--block-seconds N` (default 60), `--xdp-mode {skb,native}` (default skb), `--replay N` (replay N dataset flows, 0 to 100, default 0), `--model-file`, `--out`, and `--never-block CIDR` (can be repeated; also available in `webui.py`). Senders inside a `--never-block` IPv4 network are never blocked or dropped; their flows are still shown as Malicious, and the kernel counts them in `ST_BLOCKS_SKIPPED`. Example: `--never-block 172.28.1.1/32`. An invalid value stops the program with a usage error.

*Filter demo (no attack tools).* A stub model that says "Malicious" for everything makes the filter block the client's normal traffic:

```bash
docker compose exec ids python3 script/agent.py --iface ext0 --model DT \
  --model-file tests/fixtures/always_malicious.json --timespan 30 --block-seconds 20
```

You should see drops greater than 0 (about 57) and about 2 blocks in the summary: the first client flow is blocked, the 20-second block ends, and the next client flow is blocked again. In a second terminal you can watch the client with `docker compose logs -f client`. You should see `FAIL` lines (`wget: download timed out`) while the client is blocked and `OK` lines again after the block ends. The exact numbers differ a little from run to run.

> [!NOTE]
> Only one capture can run per interface at a time. Do not start a capture in the web UI while a command-line run is active.

**Step 6. Task 3: the web UI.** The page listens only on the management network, so open it from the host:

```bash
xdg-open http://172.28.0.2:8080
```

The page only accepts JSON requests that come from its own page (same origin, its own address). Inside the container it can be reached only from the management network (`mgmt0`); a request from the client network is refused.

Controls:

- **Available Local Interfaces:** choose `ext0`.
- **Enter Timespan:** seconds to capture, for example 30.
- **Model:** DT, XGB or ALL.
- **Replay dataset flows:** 0 to 100, default 20. Each start replays that many recorded dataset flows (half normal, half DDoS) through the real kernel program, so the table shows a random mix of Normal and Malicious rows. Nothing is sent on the network. Replayed senders look like 10.99.x.y.
- **Start Packet Capture:** starts the run. The **Algorithm Output** table fills with Src IP, Src Port, Dst IP, Dst Port, Timestamp and Result.

You should see Normal rows for the live client and, with replay on, some Malicious rows from 10.99.x.y addresses.

**Step 7. Proof that it runs in the kernel.** Use two terminals in `Lab4`. Terminal B only works while A is running, because the program and its tables are removed when the capture ends. IDs and counts differ on every run.

Terminal A (keep it running):

```bash
docker compose exec ids python3 script/agent.py --iface ext0 --model ALL --timespan 120 --replay 60
```

Terminal B, one command at a time:

```bash
# 1. Is the XDP program attached to the interface?
docker compose exec ids bpftool net show dev ext0
# 2. The checked and compiled program
docker compose exec ids bpftool prog show name xdp_ids
```

You should see an `xdp:` line for `ext0` (generic mode), and a line for `xdp_ids` with numbers such as `xlated 5632B  jited 3241B` (they can differ slightly with the compiler version in the image).

```bash
# 3. The model and settings live in kernel maps
docker compose exec ids sh -c 'P=/sys/fs/bpf/lab4/ext0; echo "== maps =="; ls $P/maps; echo "== programs =="; ls $P/progs; echo "== config (mode 3 = ALL) =="; bpftool map lookup pinned $P/maps/config key 0 0 0 0; echo "== first node of the decision tree =="; bpftool map lookup pinned $P/maps/nodes key 0 0 0 0'
```

You should see the maps and programs listed, `mode: 3` (ALL), `n_xgb_trees: 20` and `block_ns: 60000000000` (60 seconds), then the first tree node: a feature number, a threshold, and the left and right child numbers.

```bash
# 4. Counters kept inside the kernel program
docker compose exec ids python3 -c "import sys; sys.path.insert(0, 'script'); import bpf_ctl, flowview; print(flowview.parse_stats(bpf_ctl.dump('stats', '/sys/fs/bpf/lab4/ext0')))"
```

You should see counters such as `ST_PKTS`, `ST_DROP`, `ST_FLOWS_MALICIOUS` and `ST_BLOCKS_ADDED`; the last three are above 0 when replay is on.

```bash
# 5. The kernel blocklist (blocked senders)
docker compose exec ids bpftool map dump pinned /sys/fs/bpf/lab4/ext0/maps/blocklist
```

You should see pairs of numbers. The key is the blocked sender's IPv4 address written as one number (little-endian); the value is when the block ends. To turn a key into a normal address:

```bash
python3 -c "import socket,struct; print(socket.inet_ntoa(struct.pack('<I', 182543114)))"
```

This prints `10.99.225.10`. Put your own key in place of 182543114. Every key should decode to a 10.99.x.y address (a replayed sender). After Terminal A finishes, run command 1 again: the `xdp:` entry is gone, because the program detaches cleanly.

> [!NOTE]
> The live client (172.28.1.20) stays Normal and is never blocked. The Malicious rows come from dataset replay. Blocking of live requests is shown by the filter demo in Step 5.

**Step 8. Full teardown.** Removes the containers, networks, images and volumes of this lab.

```bash
docker compose down --rmi all --volumes --remove-orphans
docker rmi python:3.12-slim          # base image of the IDS build
docker builder prune -f              # optional: build cache
docker ps -a; docker images; docker network ls
ip netns list                        # no lab4t1
```

You should see no Lab 4 entries. The `.venv`, `models/` and `outputs/` folders stay on disk.

## Optional: classify real captured traffic (Wireshark, CICFlowMeter, kernel)

This part shows the kernel models on traffic you capture yourself. You record the client's normal traffic with Wireshark, turn the recording into a table of flows with CICFlowMeter, and let the kernel classify every row. No attack tools are used.

1. **Step 0** (the `sysctl` command), then `docker compose up -d --build`. Check that `docker compose logs -f client` shows `OK` lines (Ctrl+C to leave).
2. **Capture.** Find the bridge between the client and the IDS:
   ```bash
   BR=br-$(docker network inspect lab4_front -f '{{.Id}}' | cut -c1-12); echo "$BR"
   ```
   In Wireshark pick that interface, set the capture filter `net 172.28.1.0/24`, capture for about a minute, then save as **Wireshark/tcpdump - pcap** (classic pcap, not pcapng). Command-line alternative: `sudo dumpcap -i "$BR" -f "net 172.28.1.0/24" -a duration:60 -w ~/lab4_live.pcapng`, then `editcap -F pcap ~/lab4_live.pcapng ~/lab4_live.pcap`. The network name changes if the networks are recreated, so look it up again each time.
3. **Convert to flows with CICFlowMeter** (Java version 4; `$CFM` is the folder of your CICFlowMeter build; it must write IAT columns in microseconds). Put the pcap in `cfm_in/`:
   ```bash
   mkdir -p cfm_in cfm_out && cp ~/lab4_live.pcap cfm_in/
   java -Djava.library.path="$CFM/jnetpcap/linux/jnetpcap-1.4.r1425" -cp "$HOME/cfm/CICFlowMeter-4.0/lib/*" cic.cs.unb.ca.ifm.Cmd cfm_in cfm_out
   head -3 cfm_out/lab4_live.pcap_Flow.csv; wc -l cfm_out/lab4_live.pcap_Flow.csv
   ```
   You should see `Packet stats: Total=4029, Valid=4029, Discarded=0` for the recorded example and a CSV with 626 lines (header plus 625 flows). The example files are already in the repository: `cfm_in/lab4_live.pcap` and `cfm_out/lab4_live.pcap_Flow.csv`.
4. **Classify in the kernel** (models in `models/` are used unchanged):
   ```bash
   for M in DT XGB ALL; do
   docker run --rm --privileged -e LAB4_UID="$(id -u)" -e LAB4_GID="$(id -g)" \
     -v "$PWD/models:/lab4/models:ro" -v "$PWD/outputs:/lab4/outputs" \
     -v "$PWD/cfm_out/lab4_live.pcap_Flow.csv:/data/input.csv:ro" \
     lab4-ids:latest python3 script/csv_kernel.py --csv /data/input.csv --name lab4_live --model "$M"
   done
   column -s, -t < outputs/live_csv/lab4_live_ALL.csv | head -25
   python3 -m json.tool outputs/live_csv/lab4_live_ALL_summary.json
   ```
   You should see `classified 625 of 625 rows, Malicious 0; kernel == python on 625`. `Result` follows `--model`; the summary lists rows read, classified and skipped, the counts per model, and `kernel_python_agreement`, which must be 1.0.

Things that can go wrong here:

- **tshark or capinfos "permission denied" on files under Documents:** copy the pcap to your home folder first.
- **Wireshark shows no `br-...` interface:** your user must be in the `wireshark` group, and you must log out and in once.
- **The CICFlowMeter start script fails with `UnsatisfiedLinkError`** (the zip has duplicate entries, so the native library is missing): call Java directly as above. A "zip bomb" warning from `unzip` is harmless.
- **Limits.** Only the classification code is exercised here (not the in-kernel flowmeter or the blocklist), and nothing is dropped. CICFlowMeter and the kernel flowmeter can compute slightly different features for the same traffic.

## Results

All numbers come from the files in `outputs/` and `models/`.

**Held-out test data** (22,818 flows; `outputs/metrics/comparison_test.csv`). The integer versions are the ones that run in the kernel.

| Model | Accuracy | Precision | Recall | F1 | False alarms (FP) | Missed attacks (FN) |
|---|---|---|---|---|---:|---:|
| Decision Tree (depth 6), float | 0.9993 | 0.9999 | 0.9992 | 0.9995 | 2 | 14 |
| Decision Tree, integer | 0.9993 | 0.9999 | 0.9992 | 0.9995 | 2 | 14 |
| XGBoost (20 trees, depth 4), float | 0.9993 | 0.9998 | 0.9992 | 0.9995 | 3 | 13 |
| XGBoost, integer | 0.9993 | 0.9998 | 0.9992 | 0.9995 | 3 | 13 |

How to read it: out of 22,818 flows, the Decision Tree gets 16 wrong and XGBoost 16 wrong. The integer (kernel) versions give exactly the same counts as the float versions. The tree depths were picked on separate validation data (`outputs/metrics/depth_selection.json`). The whole kernel model has 381 tree nodes (`models/kernel_model.json`).

**Do the versions agree?** (`outputs/metrics/parity.json`, `outputs/kernel/kernel_tests.log`). Integer and float models agree on all 22,818 test rows (0 mismatches; biggest score difference 4.0e-5). The 33 kernel tests pass, including `test_kernel_parity`, which compares the kernel with the Python integer model on 1,024 test vectors (`models/test_vectors.json`).

**What the models look at.** Two features dominate both models: `Fwd Packet Length Max` (the largest request packet) and `Total Length of Fwd Packets` (the total request bytes). The other eight features add little. In plain words: the models mostly judge how big the request packets are. The exact weights are in `outputs/metrics/feature_importance.md`, a file that `script/train.py` writes when you run it (Step 1).

**Kernel cost** (`outputs/kernel/timing.json`), average nanoseconds per packet, 100,000 repeats:

| Packet type | Decision Tree | XGBoost | ALL |
|---|---:|---:|---:|
| Packet in the middle of a flow | 67 | 57 | 56 |
| Packet that triggers classification | 94 | 251 | 313 |

A packet the program does not track (ARP, IPv6, ICMP, ...) costs 9 ns. The program is 5,632 bytes as translated and 3,241 bytes after JIT compilation (`outputs/kernel/prog_sizes.json`). Timings vary by tens of nanoseconds from run to run.

**Live runs on the Docker topology** (`outputs/realtime/*_summary.json`):

| Run | Result |
|---|---|
| Normal traffic, 60 s each for DT (`20261208-221909`), XGB (`20261208-222010`) and ALL (`20261208-222112`) | 118, 120 and 118 flows classified, 0 Malicious, 0 drops |
| Filter demo, always-Malicious stub model, DT, 30 s, block 20 s (`20261208-225928`) | 2 flows Malicious, 2 blocks, 57 packets dropped (the first block ended after 20 s and the next client flow was blocked again) |
| ALL with 60 replayed dataset flows, 120 s (`20261208-190709`, `20261208-191119`, `20261208-191330`) | 298 flows classified in each run, 30 Malicious, 30 blocks, 31, 30 and 31 packets dropped; all 30 replayed DDoS flows dropped, none of the 30 replayed benign flows (`*_ext0_ALL_replay.json`) |
| ALL with replay, 120 s, stopped after 77 s (`20261208-230109`) | 49 flows replayed: all 26 DDoS flows dropped, all 23 benign flows passed; 26 blocks, 27 packets dropped |

**Task 4 check** (`outputs/task4/task4_check.log`): ping to both web servers by name and address and a web request to each all pass (`RESULT: all checks PASSED`).

**Live capture through CICFlowMeter** (`outputs/live_csv/lab4_live_*_summary.json`): run on 2026-12-08 (`outputs/live_csv/lab4_live_run.log`; the ALL run was repeated at 23:11:02): 625 of 625 flows classified for DT, XGB and ALL; 0 Malicious in each; kernel and Python agree on every row (agreement 1.0). This is expected, because only normal traffic was recorded.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Client log shows `FAIL` or `wget: download timed out`, every request fails | Run the Step 0 command, then `docker compose restart client`. Check with `docker compose logs -f client`: lines should say `OK`. |
| `ip -br addr` inside the ids container shows `eth0/eth1/eth2` instead of `mgmt0/ext0/int0` | Docker is older than 28.1. Update Docker Engine. |
| Docker complains about a subnet or address already in use | Subnets 172.28.0.0/24, 172.28.1.0/24 and 172.28.2.0/24 collide with another network. Run `docker network ls` and `docker network rm` the old one. |
| Files in `outputs/` belong to root | Start through `run.sh` (it sets `LAB4_UID`/`LAB4_GID`), or `export LAB4_UID=$(id -u) LAB4_GID=$(id -g)`, or `sudo chown` them. |
| `run.sh` says the CSV is missing or a git-lfs pointer | Run `git lfs pull`. |
| `capture already running on ext0` | Only one capture per interface. Stop the other one (CLI or UI) or wait for it to end. |
| A short connection never shows up in the table | Flows with fewer than 8 packets and no FIN/RST are never classified. This is a known limit (see Known limits). |
| Kernel tests or the agent fail with a verifier or helper error on an old system | The program needs Linux 5.17 or newer. Check with `uname -r`. |
| Nothing blocked for the live client | Expected: the live client is normal traffic. Use the filter demo or replay. |
| The xdp-tools demo cannot find `xdp-filter` | Install xdp-tools first (`xdp_tools/README.md`). |

> [!WARNING]
> Never attach `xdp-filter` to your real network interface (for example `enp0s3`). It can lock you out of remote access. The Task 1 demo uses its own sandbox.

## Known limits

1. **Spoofed senders.** The guard trusts the sender address written in the packet. A forged packet can therefore get an innocent address blocked. Use `--never-block` for important addresses (for example the gateway or an admin machine). On a real network, anti-spoofing filters upstream are also needed.
2. **Short flows and flow table size.** Flows with fewer than 8 packets and no FIN/RST are never classified (see Troubleshooting). A flood of one-packet connections can also push older connections out of the flow table (65,536 entries) before they are classified.
3. **Counters are not atomic.** The per-connection counters are not updated atomically across CPU cores, so rare miscounts are possible at very high packet rates.
4. **Incoming packets only.** XDP sees only incoming packets, so only client-to-server features are used (see "Only 10 forward features" in How it works).

## Security note

The IDS container runs in `privileged` mode (it loads kernel programs, mounts the BPF file system and changes network settings). Membership in the `docker` group is equal to root on the host. Use this lab on a lab VM only.

## Read more

- Report: [report/G8.Report4.pdf](report/G8.Report4.pdf)
- Slides: [report/ppt/G8.Lab4.Presentation.pptx](report/ppt/G8.Lab4.Presentation.pptx)
- Lab specification: [Lab-4.pptx](Lab-4.pptx)
- Task 1 guide: [xdp_tools/README.md](xdp_tools/README.md)
