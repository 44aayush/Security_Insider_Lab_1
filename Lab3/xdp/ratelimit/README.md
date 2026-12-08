# Lab 3, Task 4: XDP rate limiter

A tiny program that lets every sender send at most 100 packets per second and silently drops the rest, so one attacker cannot flood a server while normal users still get through.

## In plain words

- **The problem:** a flood of packets from one sender can overload a server.
- **What we built:** `xdp_ratelimit.bpf.c`, an XDP program. For every sender address it counts packets in a 1-second window. Packets 1 to 100 pass. Everything above 100 in that second is dropped.
- **What came out:** during a 5-second flood the attacker's packets were almost all dropped, while a normal user pinging at the same time lost nothing (numbers below).
- **Everything is local:** the test runs in a private network namespace on your own machine. Nothing leaves your computer.

### Words used here

| Word | Meaning |
|---|---|
| XDP | An early checkpoint in Linux's network path where a small program can drop packets |
| Network namespace | A private, separate network inside your computer, like a sealed room with its own network |
| veth pair | A virtual network cable connecting two namespaces |
| SYN flood | A flood of "let's connect" packets, a classic attack |
| `hping3` | A packet-crafting tool. Here it plays the attacker and floods. Use it only inside this private namespace on your own machine, never against other people's systems |
| `bpftool` | Tool to inspect XDP programs and their tables (maps) |
| `nstat` | Prints network counters. `IpInReceives` counts packets that reached the host's IP layer |

## What's in this folder

| Path | What it is |
|---|---|
| [xdp_ratelimit.bpf.c](xdp_ratelimit.bpf.c) | The rate limiter program |
| [Makefile](Makefile) | `make` builds `xdp_ratelimit.bpf.o` |
| [task4_terminal_output.txt](task4_terminal_output.txt) | The recorded output of our test (the numbers below come from here) |

How it works in short: one table (`rl_state`) stores, per sender address, when its current 1-second window started, how many packets it sent in the window, and the totals passed and dropped. If the table is full, the least recently used sender is forgotten. Packets that are not IPv4 (ARP, IPv6) always pass. No extra loader program is needed: the `ip` command attaches the program and `bpftool` reads the table.

## Before you start

Open a terminal (Ubuntu: **Ctrl+Alt+T**) and go to this folder: `cd Lab3/xdp/ratelimit`. Run every command from here.

- [ ] **clang and libbpf headers.** Check: `clang --version`. Install if missing: `sudo apt install clang llvm libbpf-dev gcc-multilib`.
- [ ] **Test tools.** Check: `hping3 --version`, `bpftool version`, `nstat -V`. Install if missing: `sudo apt install hping3 bpftool iproute2` (if there is no `bpftool` package, use `linux-tools-common linux-tools-$(uname -r)`).
- [ ] **`sudo` rights.** Check: `sudo -v`.

> [!WARNING]
> The test creates a virtual network and floods it with packets. It is contained in a namespace, and the last step removes everything. Do not skip the clean-up step. Do not point `hping3` at any other address.

## Run it

**Build** (no root needed):

```bash
make
```

You should see: one `clang` line and a new file `xdp_ratelimit.bpf.o`.

**Test.** Type the blocks below in a terminal, from this folder. The commands are exactly the ones we used. Each block is explained first.

> [!TIP]
> To keep a record of everything, start `script -q task4_run.txt` first (and `exit` at the very end).

1. **Build the test bed.** One namespace `atk` holds the attacker (10.0.0.2) and a normal client (10.0.0.3). A virtual cable connects it to your computer (10.0.0.1, interface `veth0`), which plays the victim. The last ping checks the cable.
   ```bash
   sudo ip netns add atk
   sudo ip link add veth0 type veth peer name veth1 netns atk
   sudo ip addr add 10.0.0.1/24 dev veth0
   sudo ip link set veth0 up
   sudo ip -n atk addr add 10.0.0.2/24 dev veth1
   sudo ip -n atk addr add 10.0.0.3/24 dev veth1
   sudo ip -n atk link set veth1 up
   ping -c 2 10.0.0.2
   ```
   You should see: 2 packets transmitted, 2 received, 0% packet loss.

2. **Baseline: a 5-second flood without XDP.** `nstat -n` resets the counters, `hping3` floods for 5 seconds, and `nstat IpInReceives` shows how many packets reached the victim.
   ```bash
   sudo nstat -n
   sudo ip netns exec atk timeout -s INT 5 hping3 -S -p 80 --flood 10.0.0.1
   sudo nstat IpInReceives
   ```
   You should see: `IpInReceives` roughly equal to the number of packets sent. Our run: 372,537 sent, 372,564 received.

3. **Attach the rate limiter** to `veth0` (generic mode) and check it is loaded.
   ```bash
   sudo ip link set dev veth0 xdpgeneric obj xdp_ratelimit.bpf.o sec xdp
   ip link show dev veth0
   sudo bpftool prog show name xdp_ratelimit
   ```
   You should see: `xdpgeneric` in the `veth0` line and a program named `xdp_ratelimit`.

4. **Same flood, now with XDP,** while the normal client pings 25 times in the background. The result of the ping is saved in `benign.txt`.
   ```bash
   sudo ip netns exec atk ping -q -c 25 -i 0.2 -I 10.0.0.3 10.0.0.1 > benign.txt &
   sudo nstat -n
   sudo ip netns exec atk timeout -s INT 5 hping3 -S -p 80 --flood 10.0.0.1
   sudo nstat IpInReceives
   wait; cat benign.txt
   ```
   You should see: far fewer packets reaching the victim, and the ping showing 0% packet loss. Takes about 5 seconds.

5. **Look at the per-sender counters** in the table.
   ```bash
   sudo bpftool map dump name rl_state
   ```
   You should see: one entry for `[10,0,0,2]` (attacker) and one for `[10,0,0,3]` (normal client), with their `passed` and `dropped` totals.

6. **Clean up.** Detach the program and delete the test bed (this also removes `veth0`).
   ```bash
   sudo ip link set dev veth0 xdpgeneric off
   sudo ip netns del atk       # also removes veth0
   exit                        # stops 'script'
   ```
   If you did not start `script`, skip the `exit` line.

## Known limits

- **Per source only.** The limit is per sender address. Spoofed or random source addresses each get a fresh budget, so this does not stop a spoofed flood.
- **LRU map of 65,536 sources.** When the map is full, the oldest sources are evicted and their counters start again.
- **Not atomic across CPUs.** The window reset is not atomic, so a source whose packets are spread over several receive queues can exceed the limit. Our test effectively ran on one CPU.
- **Linux 5.12 or newer.** The program is built with `-mcpu=v3`, which needs the atomic instructions of that kernel.

## Output files

The commands above write `task4_run.txt` and `benign.txt` into this folder. They are git-ignored (see `.gitignore`). The tracked result is [task4_terminal_output.txt](task4_terminal_output.txt).

## Results

From [task4_terminal_output.txt](task4_terminal_output.txt):

| | Packets sent by the attacker | Packets that reached the victim (`IpInReceives`) |
|---|---|---|
| Without XDP | 372,537 | 372,564 |
| With the rate limiter | 697,064 | 525 |

Reading it: without XDP almost everything arrives. With XDP only 525 got through (500 flood packets plus 25 normal pings), although more packets were sent.

| Sender | Passed | Dropped |
|---|---|---|
| Attacker 10.0.0.2 | 500 | 696,564 |
| Normal client 10.0.0.3 | 25 | 0 |

Reading it: the attacker was allowed 100 packets per second for 5 seconds (500) and everything else was dropped. The normal client was never touched: its ping had 25 of 25 packets answered, 0% packet loss.

Why `IpInReceives` and not `TcpInSegs`: with the Ubuntu firewall (`ufw`) on, flood packets are dropped before TCP sees them, so the TCP counter stays near zero even without XDP. `IpInReceives` counts earlier, so it shows what got past XDP. It counts every packet that got through, including the normal client's 25 pings (and, in the baseline, a little of the host's own traffic), which is why it is slightly above the flood's 500.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `make` says `bpf/bpf_helpers.h: No such file` | `sudo apt install libbpf-dev` |
| `asm/types.h: No such file` | `sudo apt install gcc-multilib` |
| `Operation not permitted` | Add `sudo` |
| `hping3: command not found` | `sudo apt install hping3` |
| `Cannot create namespace` / "File exists" from an earlier run | Run step 6, then start again from step 1 |
| `IpInReceives` is a bit above 500 | Normal: it also counts the normal client's pings and your computer's other traffic. The map counters are exact |

## Read more

- Report: [../../report/G8.Report3.pdf](../../report/G8.Report3.pdf)
- Slides: [../../report/ppt/G8.Lab3.Presentation.pptx](../../report/ppt/G8.Lab3.Presentation.pptx)
- Blocklist filter and xdp-tools: [../README.md](../README.md)
