# Task 1: xdp-tools (xdp-filter and xdpdump)

This guide installs the xdp-tools programs and runs a safe demo that blocks and watches packets without touching your real network.

## In plain words

- **xdp-tools** is a toolbox for XDP, the fastest place in Linux to look at network packets (before the rest of the system sees them).
- **xdp-filter** is a ready-made packet filter built on XDP. You tell it "drop packets from this address" or "drop this port" and it does so at once.
- **xdpdump** is like tcpdump, but it can see packets at the XDP hook, including the ones xdp-filter drops. It can also show what happened to each packet (passed or dropped).
- **The demo** builds a tiny private network inside your computer (a "sandbox") and tries these tools there. Your real network is never touched.

## Before you start

Open a terminal (Ubuntu: **Ctrl+Alt+T**). Commands that need `sudo` will ask for your password. The demo script also needs `ip`, `tcpdump` and `python3`; install what is missing:

```bash
sudo apt install -y git build-essential clang llvm libbpf-dev libelf-dev libpcap-dev zlib1g-dev pkg-config m4 gcc-multilib tcpdump python3
```

## Install xdp-tools from source

Do this once. Do **not** also install xdp-tools with apt: two versions would conflict.

```bash
mkdir -p ~/src
git clone --recurse-submodules https://github.com/xdp-project/xdp-tools ~/src/xdp-tools
cd ~/src/xdp-tools
./configure
make
sudo make install
sudo ldconfig
cd -        # back to where you were
```

What these do: `git clone` downloads the code, `./configure` checks that your computer has everything needed, `make` builds it, `make install` copies the programs to `/usr/local/sbin`, and `ldconfig` refreshes the library list. If `./configure` complains about a missing package, install it with apt and run it again.

## Check the installation

```bash
which xdp-loader xdp-filter xdpdump
xdp-filter help | head -5
sudo xdpdump -D
```

You should see paths under `/usr/local/sbin`, the first lines of the xdp-filter help text, and a list of your network interfaces (no error).

## Run the demo

From the `Lab4` folder:

```bash
mkdir -p xdp_tools/logs
sudo bash xdp_tools/task1_demo.sh 2>&1 | tee xdp_tools/logs/task1_demo.log
```

It takes about a minute. The text is also saved to `xdp_tools/logs/task1_demo.log`, so you can read it later with `less -R xdp_tools/logs/task1_demo.log`. The script refuses to run without root and stops with a clear message if `xdp-filter` or `xdpdump` is missing.

## The safe sandbox

- The script creates a private network area (a "network namespace" called `lab4t1`) and a virtual cable (a "veth pair") with two ends: `t1-host` (10.10.0.1, on your side, where the XDP program is attached) and `t1-ns` (10.10.0.2, inside the private area).
- All commands from the xdp-tools documentation are used unchanged, except that the interface name is replaced by `t1-host`.
- When the script ends, on success or failure, it unloads xdp-filter, stops its test web server and deletes the private area and the cable.
- Steps marked "expected to fail" (for example a ping that is blocked on purpose) do not stop the script.

> [!WARNING]
> Never attach xdp-filter to your real interface (for example `enp0s3` or `wlan0`). It can lock you out of remote access.

## What the 10 sections show

| # | Section | What it shows | You should see |
|---|---|---|---|
| 1 | `xdpdump -D`, nothing loaded | Lists interfaces and their XDP programs | No program on `t1-host` |
| 2 | `xdp-filter load --mode skb t1-host`, then `xdpdump -D` | The filter is now attached | `xdp_dispatcher` and `xdpfilt_alw_all` on `t1-host` |
| 3 | Ping from the private area | By default everything passes | 3 packets sent, 0% loss |
| 4 | `xdp-filter ip 10.10.0.2 -m src`, ping, `xdp-filter status` | Block all packets from 10.10.0.2 | Ping fails with 100% loss (on purpose); status lists the address with non-zero hit counters |
| 5 | `xdpdump --rx-capture=entry,exit` during a ping, then remove the rule | See the verdict per packet | Exit records show `XDP_DROP`; after removing the rule the ping has 0% loss |
| 6 | Port filter on TCP 8000 | Block a web port | A web request returns 200; after `xdp-filter port 8000 -m src` it times out (on purpose); status shows the port; after removing the rule it returns 200 again |
| 7 | `xdpdump -x` | Hex dump of packets at the XDP hook | Hex bytes of the ping packets |
| 8 | `xdpdump -w - \| tcpdump -r - -n` | The same packets decoded by tcpdump | Lines like `IP 10.10.0.2 > 10.10.0.1: ICMP echo request` |
| 9 | `xdp-filter poll -i 1000` | Packet and byte rates per second for 5 s | A table with a line per second |
| 10 | `xdp-filter unload t1-host`, then `xdpdump -D` | Remove the filter | Nothing loaded again |

## Cleanup check

The script cleans up by itself. To make sure:

```bash
ip netns list
```

You should see no `lab4t1`.

## Read more

- Lab 4 overview: [../README.md](../README.md)
- Demo script: [task1_demo.sh](task1_demo.sh) and its saved output [logs/task1_demo.log](logs/task1_demo.log)
- Report: [../report/G8.Report4.pdf](../report/G8.Report4.pdf)
