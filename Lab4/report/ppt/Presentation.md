# Lab 4 Presentation: DDoS Defense with eBPF/XDP (Group 8)

**Security Insider Lab I, Uni Passau, Group 8**
Justlyn Kaniyanthara Johnson (121024), Aayush Kapoor (120957), presentation 16 December 2026

Deck: `G8.Lab4.Presentation.pptx` (14 slides), built by `build_deck.js`. Source: `G8.Report4.pdf`; every number comes from the report. The scripts below are the speaker notes of each slide.

Time budget: 10 minutes plus 2 minutes discussion. Planned total 9:35. Aayush Kapoor presents slides 1-2 and 4-10 (about 6:15 including half of the conclusion), Justlyn Kaniyanthara Johnson presents slides 3 and 11-13 (about 3:20 including half of the conclusion); the conclusion, slide 14, is shared.

| Slide | Title | Speaker | Time |
|---|---|---|---|
| 1 | Lab 4: DDoS Defense with eBPF/XDP | Aayush Kapoor | 0:20 |
| 2 | Best case: classifier and filter in the kernel | Aayush Kapoor | 0:30 |
| 3 | Task 1: xdp-filter and xdpdump in a sandbox | Justlyn Kaniyanthara Johnson | 0:50 |
| 4 | One XDP program does the whole cycle | Aayush Kapoor | 0:50 |
| 5 | Ten forward features, integer trees | Aayush Kapoor | 0:45 |
| 6 | Training: depth on validation, F1 on test | Aayush Kapoor | 0:45 |
| 7 | The kernel decides what the model decides | Aayush Kapoor | 0:50 |
| 8 | Live cycle: normal traffic and the filter | Aayush Kapoor | 0:45 |
| 9 | Replay of dataset flows through the live program | Aayush Kapoor | 0:35 |
| 10 | Proof: program, maps and counters in the kernel | Aayush Kapoor | 0:35 |
| 11 | Real captured traffic through CICFlowMeter | Justlyn Kaniyanthara Johnson | 0:50 |
| 12 | Task 3: web interface | Justlyn Kaniyanthara Johnson | 0:40 |
| 13 | Task 4: Nginx, Apache and a pinger in Docker | Justlyn Kaniyanthara Johnson | 0:40 |
| 14 | Conclusion and limitations | Aayush Kapoor, Justlyn Kaniyanthara Johnson | 0:40 |

---

## Slide 1. Lab 4: DDoS Defense with eBPF/XDP

**Speaker:** Aayush Kapoor · **Time:** about 0:20

- Headline numbers: one XDP program; F1 0.9991 (DT) and 0.9989 (XGBoost) on 33,463 test flows; 30 of 30 replayed DDoS flows blocked, 0 of 30 benign.

**Script.** Welcome. This is Lab 4 of the Security Insider Lab, group 8. We moved the DDoS detection of Lab 3 into the Linux kernel. One XDP program captures packets, computes flow features, classifies each flow and drops the traffic of malicious sources. I present the kernel cycle, and Justlyn presents Task 1, the live capture, the web interface and Docker. The three numbers on the right are the result: one XDP program, an F1 score of 0.9991 for the Decision Tree and 0.9989 for XGBoost on 33,463 test flows, and 30 of 30 replayed DDoS flows blocked with none of the 30 benign flows.

## Slide 2. Best case: classifier and filter in the kernel

**Speaker:** Aayush Kapoor · **Time:** about 0:30

- Three cases on the task sheet; we build the best case.
- Presenters: Task 1 (J), real-time cycle (A), live capture (J), Task 3 (J), Task 4 (J).

**Script.** The task sheet lists three cases. In the acceptable case the classifier runs in user space and the filter in the kernel. In the best case the classifier and the filter both run in the kernel. In the also acceptable case any classifier can be combined with any filtering. We built the best case, so user space only loads the model and shows results. Below are our parts: Justlyn covers Task 1, the live capture, Task 3 and Task 4, and I cover the real-time cycle. The task sheet forbids attack tools, so we show the filter without one.

## Slide 3. Task 1: xdp-filter and xdpdump in a sandbox

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 0:50

- xdp-tools v1.6.3-32-g92a9828 built and installed.
- Sandbox: netns lab4t1, veth t1-host 10.10.0.1/24 and t1-ns 10.10.0.2/24, generic mode, trap cleanup.
- IP rule drops the ping, xdpdump shows XDP_DROP, poll counts 16 XDP_DROP packets, then unload.

**Script.** Task 1 is the configuration of xdp-tools. We built version v1.6.3-32-g92a9828 and installed it. All commands run in a sandbox: a network namespace called lab4t1 with a veth pair, the host end t1-host at 10.10.0.1/24 and the namespace end t1-ns at 10.10.0.2/24, in generic mode. A trap removes everything when the script ends, so the main uplink is never touched. The left screenshot shows the source-IP rule and the status counters, and the ping loses all packets. The right one shows xdpdump with entry and exit records, and the exit action is XDP_DROP. The poll command counted 16 packets as XDP_DROP in every period, and then we unloaded the program. xdp-filter is a static filter with no flows and no classifier, so Task 2 builds what is missing.

## Slide 4. One XDP program does the whole cycle

**Speaker:** Aayush Kapoor · **Time:** about 0:50

- client 172.28.1.20 to ext0: capture, blocklist, flowmeter, classify, filter; XDP_PASS to int0 and nginx 172.28.2.10 or apache 172.28.2.11.
- User space (agent.py, webui.py) uses bpftool; browser reaches mgmt0:8080.
- Internal errors fail open.

**Script.** This is the data path of the best case. The client at 172.28.1.20 sends HTTP requests through an IDS container that works as an inline gateway. On the interface ext0, one XDP program runs five stages. It captures the packet at the XDP hook, checks the blocklist, updates the flow in a kernel map, classifies the flow with the trees stored in maps, and blocks and drops a source that is classified as malicious. Packets that pass are forwarded through int0 to nginx at 172.28.2.10 and apache at 172.28.2.11. User space is only the agent and the web interface. They call bpftool to load the model and read the maps, and the browser reaches the interface on mgmt0, port 8080. All internal errors fail open, so the packet passes.

## Slide 5. Ten forward features, integer trees

**Speaker:** Aayush Kapoor · **Time:** about 0:45

- XDP sees ingress only: forward direction only.
- Ten features; Destination Port and Init_Win_bytes_forward excluded as shortcuts.
- Integer rule: x_int = floor(x * s); DT T = floor(t * s); XGB T = ceil(t * s) - 1; left iff x_int <= T.
- 387 nodes, 24 bytes each.

**Script.** XDP runs on ingress only, so the program sees the client-to-server direction of a flow and never the replies. Backward and bidirectional features of the dataset would mean something different if we computed them in the kernel, so we use ten forward features that the kernel computes exactly with integer arithmetic. We left out two features on purpose: the destination port, because nearly all DDoS flows go to port 80, which is the port of our demo servers, and Init_Win_bytes_forward, which is a fingerprint of the 2017 attack hosts. eBPF has no floating point, so we train on raw values and convert each threshold to an integer: x_int is the floor of x times the scale, the Decision Tree threshold is the floor of t times the scale, and for XGBoost it is the ceiling minus one. The kernel rule is always left if x_int is at most T. XGBoost leaves are stored as integers times 2 to the 16. The exported model has 387 nodes of 24 bytes each.

## Slide 6. Training: depth on validation, F1 on test

**Speaker:** Aayush Kapoor · **Time:** about 0:45

- DT depth 6, XGBoost 20 trees depth 4, chosen on validation (smallest depth within 0.0005 of the best F1).
- Test F1 0.9991 (DT) and 0.9989 (XGBoost); integer models have identical confusion matrices.
- About 99 % of the importance sits in two payload-size features.
- Within about 0.001 of the 59-feature Lab 3 models.

**Script.** We train a Decision Tree and an XGBoost model with 20 trees and no early stopping, so exactly 20 trees go to the kernel. The depth is chosen on the validation split: the smallest depth whose validation F1 is within 0.0005 of the best. That gives depth 6 for the Decision Tree and depth 4 for XGBoost. The test split is used once. The Decision Tree reaches an F1 of 0.9991 with 4 false alarms and 32 missed attacks, and XGBoost reaches 0.9989 with 11 false alarms and 31 missed attacks. The integer models have the same confusion matrices as the floating-point models. Two payload-size features, the largest forward payload and the total forward payload, carry about 99 percent of the importance. That is why ten features are enough, and it is also the main limit of the model. The scores are within about 0.001 of the Lab 3 models that use 59 features.

## Slide 7. The kernel decides what the model decides

**Speaker:** Aayush Kapoor · **Time:** about 0:50

- Python integer evaluator = float model on 33,463 test rows, 100 %, max margin error 4.5e-5.
- Kernel classify_test = Python on 1,024 vectors, exact; 18 kernel tests pass.
- Chart: ns per packet; xdp_ids 5,664 B translated, 3,263 B JIT.

**Script.** We check three links. First, the Python integer evaluator agrees with the floating-point model on all 33,463 test rows, 100 percent, and the largest XGBoost margin error is 4.5 times 10 to the minus 5. Second, a second program in the same object, classify_test, evaluates 1,024 test vectors in the kernel, and the results equal the Python evaluator exactly. Third, 18 kernel tests run the real program on crafted packets, and all of them pass. Together this means the kernel decides what the trained model decides. The chart shows the average time per packet. A packet in the middle of a flow costs between 60 and 82 nanoseconds. A classifying packet costs 120 nanoseconds with the Decision Tree, 366 with XGBoost and 542 with ALL, about the sum of both. Classification happens once per flow, so this cost is small. The verifier accepts the program with 5,664 bytes translated and 3,263 bytes JIT-compiled.

## Slide 8. Live cycle: normal traffic and the filter

**Speaker:** Aayush Kapoor · **Time:** about 0:45

- 60 s runs with DT, XGB, ALL: 118 flows classified, 0 malicious, 0 drops.
- Stub model that always answers malicious, block 20 s: 2 malicious, 55 drops, 2 blocks; the client times out while blocked.

**Script.** In the Docker topology a client requests the two web servers once per second through the gateway, normal traffic only. In 60-second runs with DT, XGB and ALL the program classified 118 flows each. None was malicious and no packet was dropped. To show the filter without an attack tool, we ran a stub model that always answers malicious, with a block time of 20 seconds. The first classified flow of the client blocked its source, 55 packets were dropped in 30 seconds, and the source was blocked a second time after the first block expired. The screenshot shows the client log. Requests fail with a timeout while the source is blocked and succeed in between. So the filter works, and with a good model it stays quiet on normal traffic.

## Slide 9. Replay of dataset flows through the live program

**Speaker:** Aayush Kapoor · **Time:** about 0:35

- Test-split flows rebuilt as TCP packets from 10.99.0.0/16 to 172.28.2.10:80, injected with bpftool prog run into the pinned xdp_ids; nothing on the wire.
- Three ALL captures: all DDoS flows dropped, no benign flow dropped.
- Kernel test: 50 of 50 DDoS malicious, 0 of 50 benign. Inter-arrival times are not reproduced.

**Script.** Real attack traffic is not allowed, so we push dataset flows through the same attached kernel program. We rebuild flows of the test split as TCP packets from sources in 10.99.0.0/16 to 172.28.2.10, port 80, and inject them with bpftool prog run into the pinned program. The real flowmeter, the models and the blocklist produce the verdicts, and nothing is sent on the wire. In three live captures with mode ALL, every replayed DDoS flow was dropped and no benign flow was dropped. A kernel test with 50 DDoS and 50 benign flows gives the same result: all 50 DDoS flows are malicious and none of the benign flows. One limit: packets in this test mode are microseconds apart, so the inter-arrival features are not reproduced.

## Slide 10. Proof: program, maps and counters in the kernel

**Speaker:** Aayush Kapoor · **Time:** about 0:35

- bpftool net show: xdp_ids attached to ext0 in generic mode.
- bpftool prog show: verified and JIT-compiled, 5,664 B and 3,263 B.
- Stats counters and the blocklist map are filled by the kernel program.

**Script.** These screenshots show that the decision is made in the kernel. The first one, bpftool net show, lists the XDP program attached to ext0 in generic mode. The second, bpftool prog show, shows the program verified and JIT-compiled, with 5,664 bytes translated and 3,263 bytes JIT. The stats counters in the wide screenshot are read from the pinned map: classified flows, malicious flows, blocks added and dropped packets are all above zero. The blocklist map on the left holds the blocked source addresses, written by the kernel program itself, each with an expiry time. After the capture the program is detached cleanly.

## Slide 11. Real captured traffic through CICFlowMeter

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 0:50

- Wireshark on lab4_front to CICFlowMeter V4 to csv_kernel.py (10 features) to classify_test in the kernel.
- 4,029 packets in about 171 s, 625 flows, 0 Malicious for DT, XGB and ALL; kernel = Python on every row.
- Normal traffic only: no detection rate.

**Script.** To run the cycle once more with real captured packets, we captured the client traffic with Wireshark on the Docker bridge lab4_front. CICFlowMeter V4 turned the capture into flows, and our script csv_kernel.py maps each row to the ten kernel features and runs classify_test in the kernel. The capture holds 4,029 packets from about 171 seconds, and CICFlowMeter wrote 625 flows. DT, XGB and ALL classified every row and found no Malicious flow, and the kernel answers equal the Python integer model on every row. The screenshot shows the run with ALL: 625 of 625 rows classified, Malicious 0. This is normal traffic only, as the task sheet allows, so it gives no detection rate.

## Slide 12. Task 3: web interface

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 0:40

- Page like the task sheet sample; Model dropdown and replay field added.
- Listens only on 172.28.0.2:8080.
- Status line of the ALL capture: 335 packets, 8 dropped, 55 classified, 7 malicious, 7 blocks.

**Script.** Task 3 is the front end. We built the page of the task sheet sample, one file with HTML, CSS and JavaScript, and a small Python server that uses the same session class as the command-line agent. The page has the list of local interfaces, where mgmt0 is hidden, a timespan from 1 to 3600 seconds, a model dropdown with DT, XGB and ALL, which we added, and a field for the number of replayed flows, from 0 to 100. Start and Stop control the capture. The Algorithm Output table shows source and destination address and port, the timestamp and the result, Normal or Malicious. The screenshot is an ALL capture, and the status line reads 335 packets, 8 dropped, 55 classified, 7 malicious and 7 blocks. The server listens only on 172.28.0.2, port 8080, so the client behind the XDP hook cannot reach it.

## Slide 13. Task 4: Nginx, Apache and a pinger in Docker

**Speaker:** Justlyn Kaniyanthara Johnson · **Time:** about 0:40

- Networks mgmt 172.28.0.0/24, front 172.28.1.0/24, back 172.28.2.0/24; nginx .10, apache .11, pinger .30, client .20, ids with mgmt0, ext0, int0.
- task4_check.sh: all checks PASSED, ping below 1 ms, 0 % loss.

**Script.** Task 4 asks for containers for Nginx and Apache and a container that pings both. Our compose file starts these three services and also the IDS gateway and the client that Tasks 2 and 3 need. There are three networks: mgmt, front and back. The IDS container has an interface on each one, named mgmt0, ext0 and int0. Nginx is at 172.28.2.10, Apache at 172.28.2.11 and the pinger at 172.28.2.30 on the back network, and the client is at 172.28.1.20 on the front network. The check script runs from the pinger: it pings both servers by name and by address and sends an HTTP request to each. All checks pass, the ping round trips are below 1 ms and there is 0 % loss.

## Slide 14. Conclusion and limitations

**Speaker:** Aayush Kapoor, Justlyn Kaniyanthara Johnson · **Time:** about 0:40

- Findings: best case works in one XDP program; kernel = model; no false drop on normal traffic; replayed DDoS blocked.
- Limits: payload-size rule from one attack file; ingress only; flows under 8 packets without FIN or RST never classified; no attack tools, so no live detection rate.
- Questions.

**Script.** To summarize, Aayush: the best case works. One XDP program captures, measures, classifies and filters, and the kernel decides what the trained model decides. Normal traffic caused no false drop, live and in the captured traffic, and all 30 replayed DDoS flows were blocked. Now the limits. The model is essentially a payload-size rule learned from one attack file. XDP sees ingress only, so there are no backward features. Flows with fewer than 8 packets and no FIN or RST are never classified. Justlyn: and because the task sheet forbids attack tools, we have no detection rate on live malicious traffic. Task 1, Task 3 and Task 4 are done, and the compose setup runs everything. Thank you, we are happy to take questions.

