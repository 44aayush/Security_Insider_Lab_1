# Lab 4 Presentation: DDoS Defense with eBPF/XDP (Group 8)

**Security Insider Lab I, Uni Passau, Group 8**
Justlyn Kaniyanthara Johnson (121024), Aayush Kapoor (120957), presentation 16 December 2026

Deck: `G8.Lab4.Presentation.pptx` (16 slides), built by `build_deck.js`. Source: `G8.Report4.pdf`; every number comes from the report. The scripts below are the speaker notes of each slide.

Time budget: about 20 minutes. Planned total 20:00. Aayush Kapoor presents slides 1, 2, 5, 6, 9, 10, 11, 12 (about 10:30 including half of the conclusion), Justlyn Kaniyanthara Johnson presents slides 3, 4, 7, 8, 13, 14, 15 (about 9:30 including half of the conclusion); the conclusion, slide 16, is shared.

| Slide | Title | Speaker | Time |
|---|---|---|---|
| 1 | Lab 4: DDoS Defense with eBPF/XDP | Aayush Kapoor | 0:30 |
| 2 | Best case: classifier in the kernel | Aayush Kapoor | 0:45 |
| 3 | Task 1: xdp-filter in a sandbox | Justlyn Kaniyanthara Johnson | 1:15 |
| 4 | Task 1: xdpdump shows XDP_DROP | Justlyn Kaniyanthara Johnson | 1:15 |
| 5 | One XDP program does the cycle | Aayush Kapoor | 1:30 |
| 6 | Ten forward features, integer trees | Aayush Kapoor | 1:30 |
| 7 | Data: 152,118 unique rows | Justlyn Kaniyanthara Johnson | 0:45 |
| 8 | Both models reach F1 0.9995 | Justlyn Kaniyanthara Johnson | 1:30 |
| 9 | Kernel equals model, at low cost | Aayush Kapoor | 1:30 |
| 10 | Live cycle: quiet on normal traffic | Aayush Kapoor | 1:30 |
| 11 | Replay: every DDoS flow dropped | Aayush Kapoor | 1:15 |
| 12 | Proof: the decision is in the kernel | Aayush Kapoor | 1:15 |
| 13 | Real captured traffic, 625 flows | Justlyn Kaniyanthara Johnson | 1:30 |
| 14 | Task 3: web interface | Justlyn Kaniyanthara Johnson | 1:15 |
| 15 | Task 4: Nginx, Apache, pinger | Justlyn Kaniyanthara Johnson | 1:15 |
| 16 | Conclusion and limitations | Aayush Kapoor, Justlyn Kaniyanthara Johnson | 1:30 |

---

## Slide 1. Lab 4: DDoS Defense with eBPF/XDP

**Speaker:** Aayush Kapoor · **Time:** about 0:30

- Headline numbers: one XDP program; F1 0.9995 for DT and XGBoost on 22,818 test flows; in four replay captures every replayed DDoS flow was dropped and no benign flow.

**Script.** Welcome. This is Lab 4 of the Security Insider Lab, group 8. In Lab 3 we detected DDoS flows in a Python process. In Lab 4 we moved the whole defense into the Linux kernel: one XDP program captures packets, computes flow features, classifies each flow and drops the traffic of a malicious source. Justlyn starts with Task 1, then I present the design, Justlyn covers the data and the training, I come back for the kernel checks and the live results, and Justlyn finishes with the real capture, the web interface and Docker. The three numbers on the right are the result: one XDP program, an F1 score of 0.9995 for both models on 22,818 test flows, and no benign flow dropped when we replayed dataset flows through the running program.

## Slide 2. Best case: classifier in the kernel

**Speaker:** Aayush Kapoor · **Time:** about 0:45

- Three cases on the task sheet; we build the best case.
- Order of the talk: Task 1 (J), architecture and features (A), data and training (J), kernel checks, live cycle, replay and proof (A), live capture, Task 3 and Task 4 (J).

**Script.** The task sheet lists three cases. In the acceptable case the classifier runs in user space and the filter in the kernel. In the best case the classifier and the filter both run in the kernel. In the also acceptable case any classifier can be combined with any filtering. We built the best case, so user space only trains and exports the models, loads them and shows results. The row below is also our agenda: Justlyn starts with Task 1, I explain the architecture and the features, Justlyn presents the data and the training, I show the kernel checks, the live cycle, the replay and the proof, and Justlyn closes with the live capture, the web interface and Docker. The task sheet forbids attack tools, so we show the filter without one.

## Slide 3. Task 1: xdp-filter in a sandbox

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 1:15

- xdp-tools v1.6.3-32-g92a9828 built and installed.
- Sandbox: netns lab4t1, veth t1-host 10.10.0.1/24 and t1-ns 10.10.0.2/24, generic (skb) mode, trap cleanup.
- IP rule on source 10.10.0.2: the ping loses all packets, status shows XDP_DROP. Port rule 8000: HTTP 200, timeout, 200 after removal.

**Script.** Task 1 is the configuration of xdp-tools. We built version v1.6.3-32-g92a9828 from source and installed it once, without a second copy from the distribution. A wrong xdp-filter rule on the main uplink can lock a remote user out, so every command runs in a sandbox that our script task1_demo.sh creates: a network namespace called lab4t1 with a veth pair. The host end t1-host at 10.10.0.1 carries the XDP program in generic mode, and the namespace end t1-ns at 10.10.0.2 is the other side. A trap removes everything when the script ends, also after an error. The screenshot shows the source-IP rule: the ping from the namespace loses all three packets, and the status output counts the drops and lists the address with its hits. For the port rule, a small web server in the namespace answers HTTP 200, times out while the rule on port 8000 exists, and answers 200 again after we remove it.

## Slide 4. Task 1: xdpdump shows XDP_DROP

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 1:15

- xdpdump --rx-capture=entry,exit records every packet at entry and at exit with the action; exit shows XDP_DROP while the rule is active.
- xdp-filter poll -i 1000: XDP_DROP total 16 packets (0 pps), XDP_PASS slowly growing; then unload.
- xdp-filter is static: no flows, no classifier. Task 2 builds what is missing.

**Script.** xdpdump attaches itself to the program that already runs on the interface. With the option rx-capture entry,exit it records every packet twice: when it enters the program and when it leaves, together with the action. While the IP rule is active, the exit lines of the packets from 10.10.0.2 show DROP, and the other traffic shows PASS. The option -x prints a hex dump, and writing the pcap to standard output and piping it into tcpdump decodes the same packets as ICMP echo requests. xdp-filter poll prints the rate per action once a second. It shows XDP_DROP at a total of 16 packets with 0 packets per second, because the counters are totals since the load and no new packet was dropped, and a slowly growing XDP_PASS count. At the end xdp-filter unload removes the program. So xdp-filter is a ready-made, static filter: an operator adds the rules, it has no notion of a flow and no classifier. Task 2 builds what is missing, a filter whose rules the kernel program writes itself from a per-flow classification.

## Slide 5. One XDP program does the cycle

**Speaker:** Aayush Kapoor · **Time:** about 1:30

- client 172.28.1.20 to ext0: capture, blocklist, flowmeter, classify, filter; XDP_PASS to int0 and nginx 172.28.2.10 or apache 172.28.2.11.
- User space (agent.py, webui.py) uses bpftool; browser reaches mgmt0:8080.
- Internal errors fail open.

**Script.** This is the data path of the best case. The client at 172.28.1.20 sends HTTP requests through an IDS container that works as an inline gateway. On the interface ext0, one XDP program runs five stages. One, it sees every frame before the IP stack. Two, it checks the blocklist and drops the packet if the source is blocked. Three, the flowmeter keeps per-flow counters in a kernel map. Four, at certain packets it classifies the flow with the trees stored in maps. Five, a malicious verdict puts the source on the blocklist and drops the packet. Packets that pass are forwarded through int0 to nginx at 172.28.2.10 and apache at 172.28.2.11. User space is only the agent and the web interface. They call bpftool to load the model and read the maps, and the browser on the host reaches the interface on mgmt0, port 8080. All internal errors fail open, so the packet passes.

## Slide 6. Ten forward features, integer trees

**Speaker:** Aayush Kapoor · **Time:** about 1:30

- XDP sees ingress only: forward direction only.
- Ten features; Destination Port and Init_Win_bytes_forward excluded as shortcuts.
- Integer rule: x_int = floor(x * s); DT T = floor(t * s); XGB T = ceil(t * s) - 1; left iff x_int <= T.
- 381 nodes, 24 bytes each.

**Script.** XDP runs on ingress only, so the program sees the client-to-server direction of a flow and never the replies. The dataset also has backward and bidirectional features. Computing them differently in the kernel would silently change their meaning, so we use ten forward features that the kernel computes exactly with integer arithmetic. We left out two features on purpose: the destination port, because nearly all DDoS flows go to port 80, which is also the port of our demo servers, and Init_Win_bytes_forward, which is a fingerprint of the 2017 attack hosts. eBPF has no floating point, so we train on raw values and convert each threshold to an integer. The kernel feature is the floor of x times the scale. The Decision Tree threshold is the floor of t times the scale, and for XGBoost it is the ceiling minus one. In both cases the kernel rule is: go left if x is at most T. XGBoost leaves are stored as integers times 2 to the 16. The exported model has 381 nodes of 24 bytes each.

## Slide 7. Data: 152,118 unique rows

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 0:45

- CIC-IDS2017 Friday DDoS file with the Lab 3 cleaning: 225,745 raw flows, 223,082 after removing 34 infinite or missing rows and 2,629 duplicates.
- Projection onto the ten features: 70,964 repeated rows removed (54,034 benign, 16,930 DDoS), so no identical row sits in two splits; 18 vectors with both labels kept.
- 152,118 rows split 70/15/15 stratified: 106,482 / 22,818 / 22,818; test has 16,663 DDoS and 6,155 benign. Different from the Lab 3 split.

**Script.** We use the Friday-afternoon DDoS file of CIC-IDS2017 with the cleaning of Lab 3. The 225,745 raw flows become 223,082 after we remove 34 rows with infinite or missing values and 2,629 duplicates. Then we project the flows onto the ten kernel features and remove 70,964 rows that repeat on the ten features and the label, 54,034 benign and 16,930 DDoS. This matters: without it, identical rows could sit in the training and in the test split and the score would look better than it is. 18 feature vectors occur with both labels, and we keep them. The remaining 152,118 rows are split 70, 15 and 15 percent, stratified, into 106,482 training, 22,818 validation and 22,818 test flows. The test split has 16,663 DDoS and 6,155 benign flows. This split differs from Lab 3, so scores of the two labs are not directly comparable.

## Slide 8. Both models reach F1 0.9995

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 1:30

- DT depth 6, XGBoost 20 trees depth 4, chosen on validation (smallest depth within 0.0005 of the best F1); test split used once.
- Test: DT 2 FP / 14 FN, XGB 3 FP / 13 FN, F1 0.9995 both; integer models have the same confusion matrices as the float models.
- Fwd Packet Length Max and Total Length of Fwd Packets dominate: essentially a payload-size rule.
- Lab 3 reports XGBoost F1 1.0000 with 59 features on another split: not directly comparable.

**Script.** We train a Decision Tree and an XGBoost model with 20 trees, a learning rate of 0.1 and no early stopping, so exactly 20 trees go to the kernel. The depth is chosen on the validation split: the smallest depth whose validation F1 is within 0.0005 of the best. That gives depth 6 for the Decision Tree and depth 4 for XGBoost. The test split is used once. On the 22,818 test flows both models reach an F1 of 0.9995. The Decision Tree makes 2 false alarms and misses 14 attacks, XGBoost makes 3 false alarms and misses 13. The integer models, which are the models as the kernel evaluates them, have the same confusion matrices as the floating-point models. Two payload-size features, the largest forward payload and the total forward payload, dominate both models, and the other eight features contribute little. That is why ten features are enough, and it is also the main limit of the model: it is essentially a payload-size rule. Lab 3 reports an F1 of 1.0000 for XGBoost with 59 features, but on another test split, so the numbers are not directly comparable.

## Slide 9. Kernel equals model, at low cost

**Speaker:** Aayush Kapoor · **Time:** about 1:30

- Python integer evaluator = float model on 22,818 test rows, 100 %, max margin error 4.0e-5.
- Kernel classify_test = Python on 1,024 vectors, exact; 33 kernel tests pass.
- xdp_ids: 5,632 B translated, 3,241 B JIT. Timing: 9 ns untracked; mid-flow 67 / 57 / 56 ns; classifying 94 / 251 / 313 ns (DT / XGB / ALL).

**Script.** We check three links. First, the Python integer evaluator agrees with the floating-point model on all 22,818 test rows, 100 percent, and the largest XGBoost margin error is 4 times 10 to the minus 5. Second, a second program in the same object, classify_test, evaluates 1,024 test vectors in the kernel, and the results equal the Python evaluator exactly. Third, 33 kernel tests run the real program on crafted packets: flowmeter counts, the classification trigger, the blocklist and its expiry, the modes, and the pass-through of ARP, IPv6, ICMP, fragments and VLAN frames. All 33 pass, as the screenshot shows. Together this means the kernel decides what the trained model decides. The verifier accepts the program with 5,632 bytes translated and 3,241 bytes JIT-compiled. The chart shows the average time per packet. A packet that is not tracked costs 9 nanoseconds, a packet in the middle of a flow 56 to 67. A packet that triggers the classification costs 94 nanoseconds with the Decision Tree, 251 with XGBoost and 313 with ALL. Classification happens once per flow, so this cost is small.

## Slide 10. Live cycle: quiet on normal traffic

**Speaker:** Aayush Kapoor · **Time:** about 1:30

- 60 s runs with DT, XGB, ALL: 118 to 120 flows classified, 0 malicious, 0 drops; each flow 5 to 7 packets, classified at its FIN.
- Stub model that always answers malicious, block 20 s, 30 s run: 68 packets, 2 classified, 2 malicious, 2 blocks, 57 drops; the two Malicious rows are 21 s apart.

**Script.** In the Docker topology a client requests the two web servers once per second through the gateway, normal traffic only. In the 60-second runs with DT, XGB and ALL the program classified 118, 120 and 118 flows. None was malicious and no packet was dropped. Each classified flow had 5 to 7 packets and was classified at its FIN. To show the filter without an attack tool, we ran a stub model that always answers malicious, with a block time of 20 seconds. The first classified flow of the client blocked its source. The block expired after 20 seconds, the next classified client flow blocked the source again, and the run ended with 2 blocks and 57 dropped packets in 30 seconds. The two screenshots show the agent output: with the real model every classified flow is Normal, with the stub the two classified flows are Malicious, 21 seconds apart. So the filter works, and with a trained model it stays quiet on normal traffic.

## Slide 11. Replay: every DDoS flow dropped

**Speaker:** Aayush Kapoor · **Time:** about 1:15

- Test-split flows rebuilt as TCP packets from 10.99.0.0/16 to 172.28.2.10:80, injected with bpftool prog run into the pinned xdp_ids; nothing on the wire.
- Four ALL captures: 3 x 60 flows (30 of 30 DDoS dropped, 0 of 30 benign) and 1 x 49 flows (26 of 26 DDoS, 0 of 23 benign).
- Kernel test: 50 of 50 DDoS malicious, 0 of 50 benign. Inter-arrival times are not reproduced; test-split flows, so not an independent test.

**Script.** Real attack traffic is not allowed, so we push dataset flows through the same attached kernel program. We rebuild flows of the test split as TCP packets from sources in 10.99.0.0/16 to 172.28.2.10, port 80, and inject them with bpftool prog run into the pinned program. The real flowmeter, the models and the blocklist produce the verdicts, and nothing is sent on the wire. In four live captures with mode ALL, every replayed DDoS flow was dropped and no benign flow was. Three captures replayed 60 flows each, 30 DDoS and 30 benign. The fourth replayed 49 flows, 26 DDoS and 23 benign, because we stopped it after 77 of the 120 seconds. A kernel test with 50 DDoS and 50 benign flows gives the same result. Two limits: packets in this test mode are microseconds apart, so the inter-arrival features are not reproduced, and the flows come from the test split, so this is consistent with the test metrics but not an independent test.

## Slide 12. Proof: the decision is in the kernel

**Speaker:** Aayush Kapoor · **Time:** about 1:15

- bpftool net show dev ext0: ext0(3) generic id 469, so program 469 is attached in generic mode.
- stats map during capture 20261208-230109: 442 packets, 436 passed, 6 dropped, 78 flows classified, 6 malicious, 6 blocks added.
- blocklist map holds 6 keys, one per block; 2780979978 is 10.99.194.165.

**Script.** These views were taken during the replay capture that started at 23:01:09 and show that the decision is made in the kernel. bpftool net show lists the XDP program with id 469 on ext0 in generic mode. The stats map, read from the pinned map, says: 442 valid IPv4 packets, 436 passed and 6 dropped, 78 flows classified, 6 of them malicious, and 6 blocks added. The blocklist map holds exactly six keys, as many as the blocks. A key is a blocked source address as a little-endian 32-bit number, and the first one, 2780979978, is 10.99.194.165, one of the replay sources. The value is the expiry time. Nobody in user space wrote these entries: the kernel program did. The config map, which we do not show here, holds mode 3, which is ALL, 20 XGBoost trees and a block time of 60 seconds, and the root node of the Decision Tree tests Fwd Packet Length Max against the threshold 21.

## Slide 13. Real captured traffic, 625 flows

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 1:30

- Wireshark on lab4_front to CICFlowMeter V4 to csv_kernel.py (10 features) to classify_test in the kernel.
- 4,029 packets in about 171 s (340 TCP connections), 625 flows, all Normal for DT, XGB and ALL; kernel == Python on every row.
- Normal traffic only: no detection rate; CICFlowMeter replaces the in-kernel flowmeter and no blocklist is used.

**Script.** To run the cycle once more with real captured packets, we captured the client traffic with Wireshark on the Docker bridge lab4_front. The capture holds 4,029 packets from about 171 seconds: 340 HTTP connections of the client plus a few SSDP packets. CICFlowMeter turned the capture into 625 flows. We used the Java version 4 that we built in Lab 2, because the course version was not available. Our script csv_kernel.py maps each row to the ten kernel features and runs classify_test in the kernel. A Python integer model re-checks every answer. DT, XGB and ALL classified all 625 rows and found no Malicious flow, and the kernel answers equal the Python model on every row. The screenshot shows the run with ALL. Limits: CICFlowMeter replaces the in-kernel flowmeter and no blocklist is used, so nothing is dropped. Only normal traffic was captured, as the task sheet allows, so this gives no detection rate. If the course CICFlowMeter is handed out, we should repeat the run.

## Slide 14. Task 3: web interface

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 1:15

- Page like the task sheet sample; Model dropdown and Replay field added.
- Listens only on 172.28.0.2:8080; mgmt0 is hidden in the interface list.
- Status line of the 30 s ALL run with Replay 20: 100 packets, 6 dropped, 18 classified, 6 malicious, 6 blocks.

**Script.** Task 3 is the front end. We built the page of the task sheet sample, one file with HTML, CSS and JavaScript and no external libraries, and a small Python server that uses the same session class as the command-line agent. The page has the list of local interfaces, where mgmt0 is hidden so the page cannot attach a program to its own interface, a timespan from 1 to 3600 seconds, a model dropdown with DT, XGB and ALL, which we added, and a field for the number of replayed flows, from 0 to 100. Start and Stop control the capture. The Algorithm Output table shows source and destination address and port, the timestamp and the result, Normal or Malicious, and the Models column shows the verdict of each model. The screenshot is a 30-second ALL run with 20 replayed flows. The status line reads 100 packets, 6 dropped, 18 classified, 6 malicious and 6 blocks. The Malicious rows are the replayed 10.99 sources, and the client 172.28.1.20 stays Normal. The server listens only on 172.28.0.2, port 8080, so the client behind the XDP hook cannot reach it.

## Slide 15. Task 4: Nginx, Apache, pinger

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 1:15

- Networks mgmt 172.28.0.0/24, front 172.28.1.0/24, back 172.28.2.0/24; nginx .10, apache .11, pinger .30, client .20, ids with mgmt0, ext0, int0.
- task4_check.sh: all checks PASSED, ping round trips below 1 ms, 0 % loss; docker compose ps shows all five services up.

**Script.** Task 4 asks for containers for Nginx and Apache and a container that pings both. Our compose file starts these three services and also the IDS gateway and the client that Tasks 2 and 3 need. There are three networks: mgmt, front and back. The IDS container has an interface on each one, named mgmt0, ext0 and int0, and it forwards with NAT. Nginx is at 172.28.2.10, Apache at 172.28.2.11 and the pinger at 172.28.2.30 on the back network, and the client is at 172.28.1.20 on the front network. docker compose ps shows all five services up. The check script runs from the pinger: three pings each to both servers by name and by address, and an HTTP request to each. All checks pass, the ping round trips are below 1 ms and there is 0 percent loss.

## Slide 16. Conclusion and limitations

**Speaker:** Aayush Kapoor, Justlyn Kaniyanthara Johnson · **Time:** about 1:30

- Findings: best case works in one XDP program; kernel = model; no false drop on normal traffic; all replayed DDoS flows blocked, no benign flow.
- Limits: payload-size rule from one attack file; ingress only; flows under 8 packets without FIN or RST never classified; replay is not an independent test; no attack tools, so no live detection rate.
- Questions.

**Script.** To summarize, Aayush: the best case works. One XDP program of 5,632 translated bytes captures, measures, classifies and filters, and the kernel decides what the trained model decides: the integer models match the float models on all 22,818 test flows and the kernel matches Python on 1,024 vectors. Normal traffic caused no false drop, live and in the 625 captured flows, and in four replay captures every DDoS flow was blocked and no benign flow. Now the limits. Justlyn: the model is essentially a payload-size rule learned from one attack file, so the high F1 shows that this attack is easy to separate by request size, not how the models handle other attacks. XDP sees ingress only, so there are no backward features. Flows with fewer than 8 packets and no FIN or RST are never classified. The replay uses test-split flows and does not reproduce timing, and because the task sheet forbids attack tools we have no detection rate on live malicious traffic. Task 1, Task 3 and Task 4 are done, and the compose setup runs everything. Thank you, we are happy to take questions.

