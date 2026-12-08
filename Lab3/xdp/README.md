# Lab 3, Tasks 4 and 5: XDP packet filtering and xdp-tools

This folder shows how Linux can drop unwanted network packets very early, using a tiny program called an XDP filter, and how to build the official `xdp-tools` kit.

## In plain words

- **The problem:** during a DDoS attack, millions of bad packets arrive. The normal Linux network path spends effort on every one of them. We want to throw bad packets away as cheaply as possible.
- **What we built (Task 4):** the rate limiter in [ratelimit/](ratelimit/README.md), which limits packets per sender (used in the report). `xdp_filter.c` is an extra example: a small program that drops every packet whose sender (source IPv4 address) is on a blocklist.
- **What we did (Task 5):** downloaded, built and tried the `xdp-tools` kit (ready-made XDP tools).
- **Safe by design:** everything runs on `lo`, the loopback interface inside your own computer, so no real network is touched.

### What are eBPF and XDP?

Think of a **security guard at the entrance of a building**. Normally every visitor walks through the lobby, the reception, the lift, and only then is turned away at an office door. That wastes everyone's time.

- **eBPF** is a way to hand the guard a short, strictly checked instruction sheet. The Linux kernel checks the sheet before use (a "verifier") so that it cannot crash anything. You do not need to rebuild the kernel.
- **XDP** is the guard's position: right at the front door, where packets first arrive from the network card, before the kernel does any other work. The guard's verdict per packet is simple: let it in (`XDP_PASS`) or turn it away (`XDP_DROP`).
- The guard keeps a **notebook** (a "map") in kernel memory. Your own commands can add or remove names in this notebook while the guard is working.

The cheap early drop is why XDP is popular for stopping DDoS floods. It also has limits: it sees raw packets only, with no knowledge of connections.

### Words used here

| Word | Meaning |
|---|---|
| Packet | A small chunk of data sent over a network |
| Source IP | The address of the sender of a packet |
| Blocklist | A list of sender addresses to drop |
| Map | A table in kernel memory shared between the XDP program and your commands |
| `lo` | The loopback interface: your computer talking to itself |
| Generic mode | The XDP mode that works on any interface, including `lo` (slower than driver mode, fine for a demo) |
| `bpftool` | The command-line tool to inspect and edit XDP programs and maps |

## What's in this folder

| Path | What it is |
|---|---|
| [xdp_filter.c](xdp_filter.c) | The blocklist filter program (extra example, not in the report) |
| [Makefile](Makefile) | Short commands: `make`, `sudo make attach`, `block`, `stats`, ... |
| [ratelimit/](ratelimit/README.md) | The rate limiter (Task 4, used in the report) |
| [xdp-tools/](xdp-tools/) | Task 5 helper script `install_and_verify.sh` and build logs |
| [logs/](logs/) | Saved build logs |
| [SS_T7/](SS_T7/) | Screenshots of the blocklist demo |
| [docs/](docs/) | Extra notes for the report |
| [_archive_full_version/](_archive_full_version/) | An older, bigger version. Not used in the report |

## Before you start

Open a terminal (Ubuntu: **Ctrl+Alt+T**) and go to this folder: `cd Lab3/xdp`. All commands below run from here.

- [ ] **Ubuntu or similar Linux with `sudo`.** Check: `sudo -v`. It should ask for your password and return silently.
- [ ] **Build tools.** Install them once:
  ```bash
  sudo apt install clang llvm libbpf-dev gcc-multilib libelf-dev libpcap-dev m4 pkg-config build-essential iproute2 bpftool
  ```
  On some Ubuntu versions there is no package named `bpftool`. Then install `linux-tools-common` and `linux-tools-$(uname -r)` instead.
- [ ] **Linux version.** Generic XDP on `lo` works on any modern kernel; we tested on 6.x. The rate limiter in [ratelimit/](ratelimit/README.md) needs 5.12 or newer.
- [ ] **No Lab 4 stack running.** The map names `blocklist` and `stats` clash with a running Lab 4 IDS container. Stop Lab 4's stack first, or `bpftool` lookups by `name` will be ambiguous.
- [ ] **Check the tools.** Run `clang --version` and `bpftool version`. Each should print a version number.

> [!WARNING]
> Attaching programs changes how your computer handles packets, so those commands need `sudo`. Run them yourself and read them first. Stay on `lo` and finish with the clean-up step. Building needs no root.

## Run it

### Extra example: the blocklist filter on `lo`

1. **Build** the program. It needs no root.
   ```bash
   make
   ```
   You should see: a `clang ...` line and a new file `xdp_filter.o`. A few seconds.

2. **Attach** it to `lo` and check it is there.
   ```bash
   sudo make attach
   sudo make status
   ```
   You should see: `xdpgeneric` on `lo` and a program named `xdp_filter_prog`.

3. **Baseline:** both pings work.
   ```bash
   ping -c 3 127.0.0.1
   ping -c 3 -I 127.0.0.2 127.0.0.1
   ```
   You should see: 0% packet loss twice. (127.0.0.2 is just a second address of your own computer.)

4. **Block** the sender 127.0.0.2, then ping again.
   ```bash
   sudo make block IP=127.0.0.2
   ping -c 3 127.0.0.1                 # still works
   ping -c 3 -I 127.0.0.2 127.0.0.1    # now fails
   ```
   You should see: the first ping works, the second shows 100% packet loss. Why: the filter drops the request coming from 127.0.0.2, so no reply is ever created.

5. **Read the counters.**
   ```bash
   sudo make stats
   ```
   You should see: two entries, key 0 = passed packets, key 1 = dropped packets, each with one value per CPU. Add up the CPU values for each key. DROP should be at least 3. Do not read PASS as "allowed IPv4 packets": it also counts other traffic that reached the hook.

6. **Optional TCP check** (two terminals).
   ```bash
   nc -l 127.0.0.1 9000                  # terminal A (some netcat versions need: nc -l -p 9000)
   nc -s 127.0.0.2 127.0.0.1 9000        # terminal B: hangs/fails while 127.0.0.2 is blocked
   ```
   Then run `sudo make unblock IP=127.0.0.2` and repeat terminal B: the connection now works.

7. **Clean up.** Always do this.
   ```bash
   sudo make unblock IP=127.0.0.2
   sudo make detach
   ```

What the filter does and does not do: it reads only the Ethernet header and the fixed 20-byte IPv4 header. Blocked senders are dropped, even if the packet is damaged. IPv6, VLAN-tagged frames and ARP are always passed.

### Task 5: xdp-tools

`xdp-tools` is the official kit around XDP. The parts we used:

| Tool | What it does |
|---|---|
| `xdp-loader` | Loads, unloads and lists XDP programs on an interface |
| `xdp-filter` | A ready-made filter (by IP address, port or MAC address) |
| `xdpdump` | Like `tcpdump`, but at the XDP layer |
| `xdp-bench` | Measures how many packets per second XDP actions can handle |
| `xdp-monitor`, `xdp-trafficgen`, `xdp-forward` | Monitoring, a traffic generator and fast forwarding |
| `libxdp` | The library that lets several XDP programs share one interface |

1. **Install the build dependencies** (the same apt line as in "Before you start"; `libpcap-dev` and `libelf-dev` are needed by xdp-tools). Optional extras: `libcap-ng-dev`, `emacs`.

2. **Download, configure and build.** No root needed. The `tee` part saves the output to a log file. Run these from `Lab3/xdp`; the log goes to `Lab3/xdp/logs/xdp-tools-build.log`.
   ```bash
   mkdir -p logs ~/src
   LOG="$PWD/logs/xdp-tools-build.log"
   git clone --recurse-submodules https://github.com/xdp-project/xdp-tools ~/src/xdp-tools
   cd ~/src/xdp-tools
   ./configure
   make 2>&1 | tee "$LOG"
   cd -
   ```
   You should see: `configure` finding clang and bpftool, then `make` finishing without errors. The tools appear as `~/src/xdp-tools/xdp-filter/xdp-filter` and so on.

3. **Try `xdp-filter` on `lo`** (needs sudo).
   ```bash
   XF=~/src/xdp-tools/xdp-filter/xdp-filter; XL=~/src/xdp-tools/xdp-loader/xdp-loader
   sudo LIBXDP_OBJECT_PATH=$HOME/src/xdp-tools/xdp-filter $XF load lo -m skb -f ipv4
   sudo $XL status
   sudo $XF ip 127.0.0.2 -m src
   ping -c 3 127.0.0.1
   ping -c 3 -I 127.0.0.2 127.0.0.1
   sudo $XF status
   sudo $XF unload lo
   sudo $XL status
   ```
   In order: load the filter on `lo`, list programs, block source 127.0.0.2, ping from both addresses, show filter status, then unload and confirm nothing is left. You should see: the ping from 127.0.0.1 works, the one from 127.0.0.2 fails.

   Why `LIBXDP_OBJECT_PATH`: this is an uninstalled build (no `make install`). The library would look for the filter's program file in `/usr/local/lib/bpf`, where nothing is installed, and `load` would fail with an "object not found" error. The variable points it at the build folder.

4. **Optional: install and self-check.** This copies the tools to `/usr/local` and runs a few checks. The script runs `make install` in `xdp-tools/xdp-tools`, so it only works if you cloned and built xdp-tools into that folder (for example `git clone --recurse-submodules https://github.com/xdp-project/xdp-tools xdp-tools/xdp-tools`) instead of `~/src/xdp-tools`. Skip this step otherwise.
   ```bash
   sudo ./xdp-tools/install_and_verify.sh
   ```
   You should see: usage text for each tool and, at the end, `ALL CHECKS PASSED`. The log is saved to `xdp-tools/logs/install_verify.log`.

## Results

| Check | Expected outcome |
|---|---|
| Ping from a blocked address | 100% packet loss |
| Ping from an unblocked address | 0% packet loss |
| `make stats` after blocking | DROP counter of at least 3 |
| `xdp-filter` rule on 127.0.0.2 | Ping from 127.0.0.2 fails, from 127.0.0.1 works |

Screenshots of the demo are in [SS_T7/](SS_T7/).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `asm/types.h: No such file or directory` | Install `gcc-multilib`, or check that `/usr/include/$(uname -m)-linux-gnu/asm/types.h` exists |
| `Operation not permitted` | You forgot `sudo` |
| `File exists` or program already attached | `sudo make detach`, then attach again |
| Verifier error on attach | Load it alone to see the log: `sudo bpftool prog load xdp_filter.o /sys/fs/bpf/xdp_test`, then remove it: `sudo rm /sys/fs/bpf/xdp_test` |
| `bpftool prog show name ...` finds nothing | bpftool shortens names to 15 characters. Use `sudo bpftool net show dev lo` |
| xdp-tools `configure` cannot find clang or llc | The compiler packages were not installed yet. Install them, open a new terminal, rerun `./configure` |
| `xdp-loader --version` is "unknown" | This version has no such option. Use `xdp-loader help` |
| `xdp-loader features lo` says "must be run as root" | Expected without sudo. Add `sudo` |
| xdp-filter `load` says object not found | Set `LIBXDP_OBJECT_PATH` as in step 3 |

## Read more

- Rate limiter (Task 4, used in the report): [ratelimit/README.md](ratelimit/README.md)
- Report: [../report/G8.Report3.pdf](../report/G8.Report3.pdf)
- Slides: [../report/ppt/G8.Lab3.Presentation.pptx](../report/ppt/G8.Lab3.Presentation.pptx)
- Lab overview: [../README.md](../README.md)
