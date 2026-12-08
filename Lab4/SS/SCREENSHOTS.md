# Lab 4 screenshots: how to retake them

The report G8.Report4 shows terminal and browser screenshots from `Lab4/SS/`. After the retrain with the current code, some of them show old values. This page lists which ones to retake, the exact commands, and how to start and stop Docker. Save each picture as PNG under `Lab4/SS/` with the exact file name given (overwrite the old file).

All commands run from the `Lab4/` folder.

> [!WARNING]
> **Do this on the host first, once after every reboot, before any `docker compose up`.** Without it the client container cannot reach the web servers and every request shows FAIL:
>
> ```bash
> sudo sysctl -w net.bridge.bridge-nf-call-iptables=0
> ```

## Which screenshots

| File | Report figure | Action | Why |
| --- | --- | --- | --- |
| SS_DOCKER_IDS | kernel tests (Task 2, verification) | Retake | old one shows "18 passed"; the code now has 33 kernel tests |
| SS_K_2 | bpftool prog show | Retake | old one shows xlated 5664B / jited 3263B; now 5632B / 3241B |
| SS_K_3 | maps, config, first tree node | Retake | the map list now also has never_block; config and root node come from the new model |
| SS_K_4 | kernel counters | Retake | new counter ST_BLOCKS_SKIPPED |
| SS_T3_3 | web UI with ALL | Retake | old model; the report quotes the status line numbers |
| SS_LIVE_3 | CSV classified in the kernel | Retake | run with the old model |
| SS_T2_3, SS_T2_5, SS_K_1, SS_K_5 | agent output, client log during filter demo, bpftool net show, blocklist dump | Retake (same look, new run) | they come from 26 Nov runs that the report will no longer cite |
| SS_T1_2, SS_T1_4, SS_T1_5, SS_T1_6, SS_T1_7_1, SS_T1_8, SS_T1_9 | Task 1 xdp-tools | Keep | task1_demo.sh only changed its cleanup; its output is the same |
| SS_LIVE_1 | Wireshark | Keep | same capture file |
| SS_T4_1, SS_T4_2 | docker compose ps, Task 4 check | Keep | output unchanged |

The other files in `SS/` are not used by the report.

## Before you start

1. **The retrain is done.** `bash run.sh` finished (it prints the web UI address at the end and leaves the containers running).
   Check:
   ```bash
   ls -l models/kernel_model.json
   ```
   The date must be today.

2. **Host setting** (the warning at the top). Check:
   ```bash
   sysctl net.bridge.bridge-nf-call-iptables
   ```
   You should see `= 0` (or "No such file or directory": then nothing is needed).

3. **In every new terminal**, run:
   ```bash
   export LAB4_UID=$(id -u) LAB4_GID=$(id -g)
   ```

4. **Screenshot tips.**
   - Use a plain prompt so shell plugins do not print alias hints into the picture (old pictures show "Found existing alias for docker compose exec"). Run `bash --norc`, then `PS1='$ '`, then `clear` before each shot.
   - Make the terminal about 120 columns wide.
   - Crop to the command and its output. On Ubuntu, Shift+PrtSc selects an area.
   - Two terminals are needed (A and B), both in `Lab4/`.

5. **Only one capture per interface.** Never run the web UI capture and an agent run at the same time.

## Step 1: Start the containers

```bash
docker compose up -d --build
sleep 5
docker compose ps
docker compose logs --tail 5 client
```

You should see five services "Up" (apache, client, ids, nginx, pinger) and client lines ending in OK.

## Step 2: SS_DOCKER_IDS (kernel tests)

This command does not overwrite `outputs/`.

```bash
docker run --rm --privileged -v "$PWD/models:/lab4/models:ro" lab4-ids:latest \
  python3 -m pytest tests/test_kernel.py -m kernel -q
```

You should see a line of dots and "33 passed". Screenshot the command and the result.

## Step 3: SS_T2_3 (command-line agent, normal traffic)

Three 60-second runs. The report table needs all three; the screenshot is of the ALL run.

```bash
docker compose exec ids python3 script/agent.py --iface ext0 --model DT  --timespan 60
docker compose exec ids python3 script/agent.py --iface ext0 --model XGB --timespan 60
clear
docker compose exec ids python3 script/agent.py --iface ext0 --model ALL --timespan 60
```

You should see JSON lines from 172.28.1.20 with `"result": "Normal"` and "DT: Normal · XGB: Normal". Screenshot the ALL command and the first 8 or so lines while it runs.

## Step 4: SS_T2_5 (filter demo with the stub model)

The stub is a model that says Malicious for everything. No attack tool is needed.

Terminal B first:

```bash
docker compose logs -f --since 1s client
```

Terminal A:

```bash
docker compose exec ids python3 script/agent.py --iface ext0 --model DT \
  --model-file tests/fixtures/always_malicious.json --timespan 30 --block-seconds 20
```

You should see in B "FAIL" and "wget: download timed out" lines while the client is blocked, and "OK" lines between the blocks. A ends with a summary with drops above 0 and 2 blocks. Screenshot terminal B (about 25 lines that show FAIL and OK). Stop B with Ctrl+C.

## Step 5: SS_K_1 to SS_K_5 (proof that it runs in the kernel)

This is one replay run. The commands in B work only while A runs, so prepare B's commands before starting A. The 120 seconds are enough if you take one picture after another. If time runs out, just start A again: any run is fine.

Terminal A:

```bash
docker compose exec ids python3 script/agent.py --iface ext0 --model ALL --timespan 120 --replay 60
```

Wait about 20 seconds (replayed flows are injected over the first 80 % of the run). Then, in Terminal B, take one picture per command.

**SS_K_1**

```bash
docker compose exec ids bpftool net show dev ext0
```

You should see "xdp:" and a line "ext0(...) generic id N".

**SS_K_2**

```bash
docker compose exec ids bpftool prog show name xdp_ids
```

You should see "xdp  name xdp_ids" and "xlated 5632B  jited 3241B".

**SS_K_3** (the same one-liner as README Step 7, command 3)

```bash
docker compose exec ids sh -c 'P=/sys/fs/bpf/lab4/ext0; echo "== maps =="; ls $P/maps; echo "== programs =="; ls $P/progs; echo "== config (mode 3 = ALL) =="; bpftool map lookup pinned $P/maps/config key 0 0 0 0; echo "== first node of the decision tree =="; bpftool map lookup pinned $P/maps/nodes key 0 0 0 0'
```

You should see never_block among the maps, `"mode": 3`, `"n_xgb_trees": 20`, `"block_ns": 60000000000` and the first tree node.

**SS_K_4**

```bash
docker compose exec ids python3 -c "import sys; sys.path.insert(0, 'script'); import bpf_ctl, flowview; print(flowview.parse_stats(bpf_ctl.dump('stats', '/sys/fs/bpf/lab4/ext0')))"
```

You should see eight counters ending with ST_BLOCKS_SKIPPED. ST_DROP, ST_FLOWS_MALICIOUS and ST_BLOCKS_ADDED are above 0.

**SS_K_5**

```bash
docker compose exec ids bpftool map dump pinned /sys/fs/bpf/lab4/ext0/maps/blocklist
```

You should see key/value pairs. Write down one key from the picture and decode it (the report caption quotes it):

```bash
python3 -c "import socket,struct; print(socket.inet_ntoa(struct.pack('<I', 182543114)))"
```

Put your key instead of 182543114. It must print a 10.99.x.y address.

**Clean detach check.** After A has finished, run the SS_K_1 command again. The "xdp:" entry is gone. No picture is needed.

## Step 6: Two more replay runs (no pictures)

The report's replay table has three runs. Run the Terminal A command of Step 5 two more times, one after the other (2 minutes each).

## Step 7: SS_T3_3 (web interface)

```bash
xdg-open http://172.28.0.2:8080
```

Choose Interface `ext0`, Timespan `30`, Model `ALL`, Replay dataset flows `20`, then click "Start Packet Capture". Take the picture while it runs, when at least one red Malicious row (10.99.x.y) is visible. Write down the status line (packets, dropped, classified, malicious, blocks); the report quotes it.

You should see Normal rows for 172.28.1.20 and some Malicious rows from 10.99.x.y.

## Step 8: SS_LIVE_3 (the Wireshark/CICFlowMeter CSV classified in the kernel)

The CSV `cfm_out/lab4_live.pcap_Flow.csv` is in the repo.

```bash
for M in DT XGB; do
docker run --rm --privileged -e LAB4_UID="$(id -u)" -e LAB4_GID="$(id -g)" \
  -v "$PWD/models:/lab4/models:ro" -v "$PWD/outputs:/lab4/outputs" \
  -v "$PWD/cfm_out/lab4_live.pcap_Flow.csv:/data/input.csv:ro" \
  lab4-ids:latest python3 script/csv_kernel.py --csv /data/input.csv --name lab4_live --model "$M"
done
clear
docker run --rm --privileged -e LAB4_UID="$(id -u)" -e LAB4_GID="$(id -g)" \
  -v "$PWD/models:/lab4/models:ro" -v "$PWD/outputs:/lab4/outputs" \
  -v "$PWD/cfm_out/lab4_live.pcap_Flow.csv:/data/input.csv:ro" \
  lab4-ids:latest python3 script/csv_kernel.py --csv /data/input.csv --name lab4_live --model ALL
```

You should see "classified 625 of 625 rows, Malicious N; kernel == python on 625". N is expected to be 0. If it is not, keep the picture as it is: the report states the real result. Screenshot the ALL command and its line.

## Step 9: Optional, screenshots you can keep

Only if you want fresh copies:

- SS_T4_1: `docker compose ps`
- SS_T4_2: `bash docker/task4_check.sh` (ends with "RESULT: all checks PASSED")
- Task 1 pictures come from the command below. It needs xdp-tools installed, see `xdp_tools/README.md`. It overwrites the tracked log `xdp_tools/logs/task1_demo.log`.

```bash
sudo bash xdp_tools/task1_demo.sh 2>&1 | tee xdp_tools/logs/task1_demo.log
```

## Step 10: List the runs for the report

This prints every agent run made after the retrain.

```bash
python3 - <<'EOF'
import json, pathlib
model_time = pathlib.Path('models/kernel_model.json').stat().st_mtime
for p in sorted(pathlib.Path('outputs/realtime').glob('*_summary.json')):
    if p.stat().st_mtime < model_time:
        continue
    s = json.loads(p.read_text()); st = s['stats']
    print(p.name.replace('_summary.json', ''), s['model'], f"{s['timespan_s']} s",
          'pkts', st['ST_PKTS'], 'classified', s['flows_classified'], 'malicious', s['flows_malicious'],
          'drops', st['ST_DROP'], 'blocks', st['ST_BLOCKS_ADDED'], 'untracked', st['ST_NOT_TRACKED'],
          'skipped', st['ST_BLOCKS_SKIPPED'])
EOF
```

You should see: DT 60 s, XGB 60 s, ALL 60 s, DT 30 s (the stub run, drops above 0), three ALL 120 s runs, and the ALL 10 s run that `run.sh` made.

## Step 11: Stop Docker

```bash
docker compose down
docker ps -a
```

You should see no lab4-... containers. The `models/`, `outputs/` and `SS/` files stay.

Full cleanup (optional, removes the images too; the next start rebuilds them):

```bash
docker compose down --rmi all --volumes --remove-orphans
```

Host setting (optional): it resets at the next reboot. To restore it right away:

```bash
sudo sysctl -w net.bridge.bridge-nf-call-iptables=1
```

## If something goes wrong

| Symptom | Fix |
| --- | --- |
| Client shows FAIL for every request | Run the sysctl command from "Before you start", then `docker compose restart client` |
| "capture already running on ext0" | Wait for the other run, or stop it (Ctrl+C / Stop button) |
| bpftool commands in B say "No such file" | The run in A has ended. Start it again |
| The web page does not open | Open it from the host browser at http://172.28.0.2:8080 (it only listens on the management network) |
