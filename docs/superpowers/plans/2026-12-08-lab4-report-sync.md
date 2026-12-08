# Lab 4 Report Sync and Submission Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Lab 4 tests, models, evidence and report (`G8.Report4`) match the code at commit `be60d43`, fix the Task 4 wording in the Lab 3 READMEs, and remove AI leftovers and files the submission does not need.

**Architecture:** Part A (Lab 4) runs in order: fix the e2e test expectations and retrain, so `run.sh` passes and all evidence comes from the current code; rewrite the prose for the changed code; redo the live runs and stale screenshots (`Lab4/SS/SCREENSHOTS.md`); rewrite numbers from the new files; update the README results and rebuild the PDF. Parts B (Lab 3 wording) and C (cleanup) are independent of Part A and of each other.

**Tech Stack:** Python 3.12 (uv), pytest, Docker 29 + Compose, bpftool, LaTeX (latexmk + LuaLaTeX + Biber; not installed on this host, so the PDF is built in the `texlive/texlive` image).

**Spec:** No spec file. The requirements are the user's request of 2026-12-08 ("Lab4 code and report G8.Report4 are not in sync … check if any screenshots need to be updated") and the review by the user's teammate, items 1–5 and 7–9, pasted into the planning session. The user skipped item 6 (Lab 1). The findings below, from `git diff 8d8d904 be60d43 -- Lab4` (the report was written at `8d8d904`), the tracked outputs and that review, are the spec.

## Findings

### Lab 4

- **F1 Preprocessing.** `preprocess.dedup_kernel_rows` (new) drops rows that repeat on (10 kernel features + label) after the Lab 3 cleaning, so no identical row sits in two splits. Current code: 70,964 rows dropped (54,034 BENIGN, 16,930 DDoS), 18 conflicting vectors kept, 152,118 rows (111,084 DDoS, 41,034 BENIGN), split 106,482 / 22,818 / 22,818. Train 77,758 DDoS / 28,724 BENIGN; val and test each 16,663 DDoS / 6,155 BENIGN. The report still says the Lab 3 split "holds the same rows" (156,157 / 33,462 / 33,463).
- **F2 Failing tests.** `tests/test_e2e.py::test_full_csv_counts` and `::test_full_csv_split_class_counts` still expect the old split, so the full `run.sh` stops at step 3 (unit tests).
- **F3 Stale evidence.** `models/*.json`, `outputs/metrics/*` and `outputs/run.log` were made by the old code on 2026-11-26 (DT 4 FP / 32 FN, XGB 11 FP / 31 FN). The teammate's run of the current code gives DT 2 FP / 14 FN and XGB 3 FP / 13 FN; 33/33 kernel tests pass; the kernel matches Python on all 225,745 rows of the Friday CSV; the Task 4 check passes. Every model-dependent number in the report must come from regenerated files, never from hand edits. The 2026-12-08 runs in `outputs/realtime/` used the new XDP program with the old models.
- **F4 XDP program** (`xdp/lab4_xdp.bpf.c`, `xdp/lab4_common.h`):
  - Order: `parse_l3` (Ethernet + IPv4 header, version 4, ihl ≥ 5) → blocklist → `parse_l4` (TCP/UDP; fragments, other protocols, `tot_len` beyond the frame, TCP `doff` < 5, truncated or inconsistent L4 pass untracked). Every valid IPv4 packet of a blocked source is dropped, whatever its protocol.
  - New `never_block` LPM trie (max 256 IPv4 prefixes): a Malicious verdict for such a source is kept and counted, but not blocked or dropped; new 8th counter `ST_BLOCKS_SKIPPED`. `ST_FLOWS_MALICIOUS` is counted before this check.
  - Explicit fail open: `walk_tree` sets an error flag (missing node, feature index ≥ 10, depth bound exhausted); a failed DT walk is Normal, any failed XGB tree makes XGB Normal (so ALL is Normal).
  - Inter-arrival and span computations clamp instead of wrapping.
  - Counters: `ST_PKTS` = valid IPv4 packets, `ST_NOT_TRACKED` = passed untracked, `ST_PASS + ST_DROP` = every packet.
  - Listings 3.1 and 3.2 use `linerange={108-129}` and `{310-317,353-361}`, which now point at the wrong code. Now: `walk_tree` doc comment at line 129, signature at 132, end at 156; blocklist lookup at 368 (check 368–375); filter step 417–431 with the blocklist update at 427.
  - Kernel evidence already re-measured with this code (tracked): 33 kernel tests, 5,632 B translated / 3,241 B JIT, new `timing.json`. The report says 18 tests, 5,664 / 3,263 B and the old timings.
- **F5 User space.** `agent.py` and `webui.py` take `--never-block CIDR` (repeatable, strict IPv4 network, checked before the kernel is touched, written in the batch step before attach); `bpf_ctl.detach` removes generic and native programs; `LAB4_UID`/`LAB4_GID` are checked up front and outputs are chowned also after a failed run; `kmodel.validate` rejects DT leaves other than 0 and 1.
- **F6 Web UI.** Host header must be `172.28.0.2:8080` (else 403), POST needs `Content-Type: application/json` (else 415) and a matching `Origin` when one is sent (else 403), 10 s socket timeout per connection, bounded stop, clean SIGTERM shutdown, capture errors shown in the status line; `docker/ids_entrypoint.sh` drops TCP 8080 on every interface except `mgmt0`.
- **F7 Docker and run.sh.** Compose mounts `${LAB4_MODELS:-./models}` and `${LAB4_OUT:-./outputs}`; `run.sh --quick` writes only to `models_quick/` and `outputs_quick/`; `run.sh` warns when `bridge-nf-call-iptables=1`, builds on the host only if clang exists, and tees the kernel tests to `outputs/kernel/kernel_tests.log`. The report says `run.sh` was not used because the CSV was a git-lfs pointer; the CSV is now present.
- **F8 README.** `Lab4/README.md` section "Results" cites the old metrics and says the kernel numbers "differ slightly from the submitted report". Both become wrong after Part A.
- **F9 Replay miss.** The 2026-12-08 11:43 replay run passed one 2-packet DDoS flow (both models said Normal). It is a real model miss; the old code misses it too.

### Lab 3 and cleanup

- **F10 Task 4 wording.** `Lab3/README.md` (lines 10, 160) and `Lab3/xdp/README.md` (lines 8, 38, 66) present `xdp_filter.c` as Task 4 work. The report's Task 4 is the per-source rate limiter in `xdp/ratelimit/`; `xdp_filter.c` is an extra example.
- **F11 AI leftovers.** "user decision" in `Lab3/script/comparison.py:28`, `plot_utils.py:22`, `plots_confusion.py:24`, `plots_metrics.py:4`; "handed to an LLM" in `Lab3/script/run_report.py:3`.
- **F12 Unneeded files.** `Lab3/xdp/_archive_full_version/` (42 files), `Lab3/xdp/docs/` (`README.txt`), and the deck generators `Lab2/report/presentation/build_deck.js`, `Lab3/report/ppt/build_deck.js` (the user keeps `Lab4/report/ppt/build_deck.js` and `Lab5/`). References to update: `Lab3/xdp/README.md` (table rows `docs/` and `_archive_full_version/`), `Lab2/README.md` (slides part of "Rebuild the report and slides (optional)", Troubleshooting row for `node build_deck.js`).

### Out of scope

- Lab 1 (skipped by the user), Lab 2 and Lab 3 results (the teammate's full runs pass and match their reports).
- The Lab 4 deck content (`report/ppt/`): it has the same old numbers, and `Presentation.md` dates the talk on 16 December 2026. Follow-up, see the end.

## Screenshots (Lab 4)

| File | Action | Reason |
|---|---|---|
| `SS_DOCKER_IDS` | retake | shows `18 passed`; the code has 33 kernel tests |
| `SS_K_2` | retake | shows `xlated 5664B jited 3263B` |
| `SS_K_3` | retake | map list lacks `never_block`; config and root node of the old model |
| `SS_K_4` | retake | counters lack `ST_BLOCKS_SKIPPED` |
| `SS_T3_3` | retake | old model; the text quotes its status line |
| `SS_LIVE_3` | retake | CSV run with the old model |
| `SS_T2_3`, `SS_T2_5`, `SS_K_1`, `SS_K_5` | retake (same look) | from 2026-11-26 runs the report will no longer cite; the K_5 caption quotes a key from the picture |
| `SS_T1_2`, `_4`, `_5`, `_6`, `_7_1`, `_8`, `_9` | keep | `task1_demo.sh` only changed its cleanup and the temp web root; same output |
| `SS_LIVE_1` | keep | same pcap |
| `SS_T4_1`, `SS_T4_2` | keep | services and check output unchanged |

The commands, including Docker start and shutdown, are in `Lab4/SS/SCREENSHOTS.md` (written in the planning session).

## Global Constraints

- Every number in the Lab 4 report comes from a tracked file under `Lab4/outputs/` or `Lab4/models/`, and the caption or text names the file (rule stated in `introduction.tex`).
- No code changes, except the test expectations in `Lab4/tests/test_e2e.py` and the comments of F11.
- Do not touch `Lab1/`. Keep `Lab5/` and `Lab4/report/ppt/build_deck.js` (user decision, 2026-12-08). Do not add new .md files in Lab1–Lab4.
- No attack tools: only client traffic, the stub model and dataset replay.
- Before any `docker compose up`: `sudo sysctl -w net.bridge.bridge-nf-call-iptables=0`.
- Keep old files in `Lab4/outputs/realtime/`; the report cites only runs made after the retrain.
- Keep the compact report: edit sentences and table rows; no new sections, figures or tables.
- README edits follow the non-engineer style (plain words, "You should see").
- Commands of Part A run from `Lab4/`, of Parts B and C from the repo root. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A stale number survives in the abstract, introduction, discussion, conclusion or README while the chapter tables are updated. A reader expects one value everywhere. Pinned by Task 5 Step 3a.
2. A replay run blocks fewer than all DDoS flows or drops a benign one (F9). The table states what happened and one sentence names the cause from the `.jsonl` row; nobody re-runs until the numbers look good. Pinned by Task 4 Step 4.
3. The retrain selects other depths, node counts or feature importances. Text that says "depth 6", "depth 4", "387 nodes", "roots[1..20]" or "payload-size rule" must follow the files. Pinned by Task 4 Steps 2 and 8.
4. The Lab 3 comparison is no longer like-for-like (different test split after the dedup). Readers expect no "within 0.001 of Lab 3" claim on different test sets. Pinned by Task 4 Step 4.
5. A deleted file is still linked from a README (a broken link in the submission). Pinned by Task 8 Step 3.

---

## Part A: Lab 4

### Task 1: Fix the e2e expectations and retrain

**Files:**
- Modify: `Lab4/tests/test_e2e.py:16-34`
- Regenerated by the run, never edited by hand: `Lab4/models/{kernel_model,replay_flows,test_vectors}.json`, `Lab4/outputs/metrics/*`, `Lab4/outputs/run.log`, `Lab4/outputs/kernel/*`, `Lab4/outputs/live_csv/Friday-WorkingHours-Afternoon-DDos_ALL_summary.json`, `Lab4/outputs/task4/task4_check.log`, one new 10 s run in `Lab4/outputs/realtime/`

**Interfaces:**
- Produces: the files of the source map in Task 4; a full `run.sh` that passes.

- [ ] **Step 1: Run the e2e tests to see them fail.**

  Run: `.venv/bin/pytest tests/test_e2e.py -m e2e -q`
  Expected: `2 failed`; the first assertion error shows `{'train': 106482, 'val': 22818, 'test': 22818}` against `{'train': 156157, …}`.
- [ ] **Step 2: Update the expectations** (raw and clean asserts stay; docstrings say "after the kernel-feature dedup").

  In `test_full_csv_counts`, replace the split asserts with:
  ~~~python
  assert s["kernel_duplicate_rows"] == {"n": 70_964, "by_class": {"BENIGN": 54_034, "DDoS": 16_930}}
  assert s["kernel_conflicting_vectors"] == 18
  assert s["kernel_shape"] == [152_118, common.N_FEATURES]
  assert s["kernel_class_counts"] == {"DDoS": 111_084, "BENIGN": 41_034}
  assert s["split_sizes"] == {"train": 106_482, "val": 22_818, "test": 22_818}
  assert splits.x_test.shape == (22_818, common.N_FEATURES)
  ~~~
  In `test_full_csv_split_class_counts`:
  ~~~python
  assert counts["train"] == {"DDoS": 77_758, "BENIGN": 28_724}
  assert counts["val"] == {"DDoS": 16_663, "BENIGN": 6_155}
  assert counts["test"] == {"DDoS": 16_663, "BENIGN": 6_155}
  ~~~
- [ ] **Step 3: Run the e2e tests again.**

  Run: `.venv/bin/pytest tests/test_e2e.py -m e2e -q`
  Expected: `2 passed`.
- [ ] **Step 4: Preflight.** `ls -lh Friday-WorkingHours-Afternoon-DDos.csv` shows about 74 MB (not a few hundred bytes; else `git lfs pull`). `sysctl net.bridge.bridge-nf-call-iptables` shows `= 0` or "No such file" (else `sudo sysctl -w net.bridge.bridge-nf-call-iptables=0`). Then `docker compose down` (the running stack uses the old image).
- [ ] **Step 5: Full run.**

  Run: `bash run.sh 2>&1 | tee ~/lab4_runsh.log` (about 10 minutes)
  Expected: step 3 ends with `passed` (no failures), `RESULT: all checks PASSED` in step 8, the web UI address at the end. The containers stay running for Task 3.
- [ ] **Step 6: Check the regenerated files.**
  ~~~bash
  .venv/bin/python - <<'EOF'
  import csv, json
  s = json.load(open('outputs/metrics/preprocess_summary.json'))
  assert s['split_sizes'] == {'train': 106482, 'val': 22818, 'test': 22818}, s['split_sizes']
  p = json.load(open('outputs/metrics/parity.json'))
  assert p['n'] == 22818 and p['ac_pass'], p
  rows = {r['Model']: r for r in csv.DictReader(open('outputs/metrics/comparison_test.csv'))}
  assert (rows['Decision Tree (integer)']['FP'], rows['Decision Tree (integer)']['FN']) == ('2', '14'), rows
  assert (rows['XGBoost (integer)']['FP'], rows['XGBoost (integer)']['FN']) == ('3', '13'), rows
  f = json.load(open('outputs/live_csv/Friday-WorkingHours-Afternoon-DDos_ALL_summary.json'))
  assert f['rows_read'] == 225745 and f['kernel_python_agreement'] == 1.0, f
  meta = json.load(open('models/kernel_model.json'))['meta']
  assert meta['created'] >= '2026-12-08', meta
  assert '33 passed' in open('outputs/kernel/kernel_tests.log').read().splitlines()[-1]
  print('ok', meta, json.load(open('outputs/kernel/replay_summary.json')))
  EOF
  grep 'replay pool' outputs/run.log | tail -1
  ~~~
  Expected: `ok {…}` with the new depths and node count, and a replay pool line (expected `{'DDoS': 500, 'BENIGN': 500}`; if smaller, Task 4 quotes it as it is). If the FP/FN values differ from the teammate's 2/14 and 3/13, stop and report: training is then not reproducible.
- [ ] **Step 7: Commit.**
  ~~~bash
  git add Lab4/tests/test_e2e.py Lab4/models Lab4/outputs Lab4/SS/SCREENSHOTS.md docs/superpowers/plans/2026-12-08-lab4-report-sync.md
  git commit -m "Lab4: e2e expectations for the kernel-feature dedup; retrain models and refresh evidence"
  ~~~

### Task 2: Report prose for the changed code behaviour

**Files:**
- Modify: `Lab4/report/chapters/introduction.tex` (paragraph "Data")
- Modify: `Lab4/report/chapters/task2_cycle.tex` (sections arch, int, xdp, "User space with bpftool", training (first sentence), live (counter sentence), livecsv ("Kernel classification", "Problems"))
- Modify: `Lab4/report/chapters/task3_ui.tex`, `task4_docker.tex`, `discussion.tex` ("Other limits"), `appendix.tex`

**Interfaces:**
- Produces: listings `linerange={129-156}` (`lst:walk`) and `linerange={368-375,417-431}` (`lst:block`); the F1 dedup numbers in the introduction. Task 4 fills every other number.

- [ ] **Step 1: Introduction, paragraph "Data".** Keep the Lab 3 cleaning sentence (225,745 → 223,082). Replace the split part with F1: projection onto the 10 kernel features, 70,964 repeated (features + label) rows removed so no identical row sits in two splits, 18 vectors with both labels kept, 152,118 rows, stratified 70/15/15 split 106,482 / 22,818 / 22,818, test 16,663 DDoS and 6,155 benign (`outputs/metrics/preprocess_summary.json`). Say that the split therefore differs from Lab 3.
- [ ] **Step 2: Section arch.** TikZ node `s5`: `5 filter: malicious $\to$ block source, drop` gets ` (unless never\_block)`. Enumerate: item 1 describes `parse_l3` and what passes untouched (non-IPv4 incl. ARP, IPv6, VLAN; malformed IPv4 header); item 2 says the blocklist drops every valid IPv4 packet of the source, whatever its protocol; item 3 starts with the `parse_l4` step, lists what passes untracked (F4, first bullet) and notes the inter-arrival clamp; item 5 adds `never_block`, `ST_BLOCKS_SKIPPED` and the explicit fail open (F4, bullets 2–3).
- [ ] **Step 3: Section xdp, listings.** Set `linerange={129-156}` for `lst:walk` (doc comment and function) and `linerange={368-375,417-431}` for `lst:block`. The `lst:walk` caption mentions the error flag; the text says a failed walk is Normal. The `lst:block` caption names the blocklist check before the L4 parse and the filter step with the `never_block` exception.

  Run: `sed -n '129p;132p;156p;368p;417p;427p;431p' xdp/lab4_xdp.bpf.c`
  Expected, in this order: `/* Purpose: walk one tree …`, `static __always_inline __s32 walk_tree(…`, `}`, `expiry = bpf_map_lookup_elem(&blocklist, &p.key.saddr);`, `if (verdict == V_MALICIOUS) {`, `bpf_map_update_elem(&blocklist, &p.key.saddr, &until, BPF_ANY);`, `}`.
- [ ] **Step 4: Sections int and "User space with bpftool".** Section int: one clause that the loader rejects DT leaves other than 0/1. User space: the command line becomes `agent.py --iface ext0 --model {DT,XGB,ALL} --timespan S --block-seconds B --replay N [--never-block CIDR] [--xdp-mode skb|native]`; add the F5 facts in two sentences.
- [ ] **Step 5: Section training, first sentence.** Replace "port the cleaning and the 70/15/15 split of Lab 3, so the test split holds the same rows" with the dedup reason in one sentence and a reference to the introduction.
- [ ] **Step 6: Section live, counter sentence.** Replace "The counter `ST_PASS` also counts untracked packets, so it can exceed `ST_PKTS`." with the F4 counter definitions, plus "`ST_BLOCKS_SKIPPED` stays 0 without `--never-block`".
- [ ] **Step 7: Section livecsv.** "We did not use run.sh, because it retrains and the CSV in this checkout is a git-lfs pointer" becomes: the CSV was classified with the `docker run` of the appendix, with the trained models mounted read-only, because `run.sh` retrains first. Paragraph "Problems": add that `run.sh` now prints a warning when the value is 1. Leave the run date for Task 4.
- [ ] **Step 8: task3_ui.tex.** Controls/API bullet: `POST /api/start` answers 202, 400 (invalid input), 403 (wrong Host or Origin), 409 (running), 413 (body > 4 KB), 415 (not JSON). Replace the "The server validates every field …" paragraph with F6, keeping the sentence on the management address. Leave the screenshot paragraph numbers for Task 4.
- [ ] **Step 9: task4_docker.tex.** In the privileged-container paragraph add one sentence on the entrypoint (NAT on `int0`, the 8080 rule) and one on the `LAB4_MODELS`/`LAB4_OUT` mounts used by `run.sh --quick`.
- [ ] **Step 10: discussion.tex, "Other limits".** "Only IPv4 TCP and UDP are inspected; everything else passes." gets the exception for blocked sources; add that `never_block` protects gateways from a false block while the verdict stays visible, and that internal errors fail open.
- [ ] **Step 11: appendix.tex.** First listing: add `sudo sysctl -w net.bridge.bridge-nf-call-iptables=0` before `docker compose up -d`; mark `make -C xdp` optional (comment: the image builds the object); kernel tests as in `run.sh` step 6: `docker run --rm --privileged -e LAB4_UID -e LAB4_GID -v "$PWD/models:/lab4/models:ro" -v "$PWD/outputs:/lab4/outputs" lab4-ids:latest python3 -m pytest tests/test_kernel.py -m kernel -q 2>&1 | tee outputs/kernel/kernel_tests.log`; last line `docker compose down`. One sentence after the listing: `bash run.sh --quick` is the short path, and `SS/SCREENSHOTS.md` lists the commands behind every screenshot.
- [ ] **Step 12: Check stale phrases.**

  Run: `grep -nE "108-129|310-317|holds the same rows|git-lfs pointer|can exceed" report/chapters/*.tex`
  Expected: no output.
- [ ] **Step 13: Commit.**
  ~~~bash
  git add Lab4/report/chapters
  git commit -m "Lab4 report: describe current XDP program, UI hardening and preprocessing"
  ~~~

### Task 3: Live runs and screenshots

**Files:**
- Modify (overwrite): `Lab4/SS/SS_DOCKER_IDS.png`, `SS_T2_3.png`, `SS_T2_5.png`, `SS_K_1.png` … `SS_K_5.png`, `SS_T3_3.png`, `SS_LIVE_3.png`
- Created by the runs: new `outputs/realtime/*` files, `outputs/live_csv/lab4_live_{DT,XGB,ALL}{.csv,_summary.json}`

Who: the user takes the pictures (needs a screen); an agent may run the CLI parts.

**Interfaces:**
- Consumes: retrained models and the running stack from Task 1.
- Produces for Task 4: run IDs of 3 normal runs (DT/XGB/ALL, 60 s), the stub run (DT, 30 s), 3 replay runs (ALL, 120 s, `--replay 60`; the first one is the K-proof run), the web UI status line, the blocklist key and address shown in `SS_K_5`.

- [ ] **Step 1: Run `Lab4/SS/SCREENSHOTS.md` steps 1–8 in order.**
- [ ] **Step 2: List the runs** with `SCREENSHOTS.md` step 10.
  Expected: DT 60 s, XGB 60 s, ALL 60 s, DT 30 s (drops > 0), three ALL 120 s, plus the ALL 10 s run of `run.sh`. Copy the output; it goes into the commit message body.
- [ ] **Step 3: Check the pictures.**

  Run: `find SS -name '*.png' -newer models/kernel_model.json | sort`
  Expected: at least the 10 files listed under "Files" (more only if optional pictures of `SCREENSHOTS.md` step 9 were retaken).
- [ ] **Step 4: Stop Docker** (`SCREENSHOTS.md` step 11) **and commit.**
  ~~~bash
  git add Lab4/SS Lab4/outputs
  git commit -m "Lab4: retake stale screenshots and record live runs with the retrained models" -m "<output of Step 2>"
  ~~~

### Task 4: Numbers, tables and captions from the new evidence

**Files:**
- Modify: `Lab4/report/includes/abstract.tex`, `Lab4/report/chapters/task2_cycle.tex`, `task3_ui.tex`, `discussion.tex`, `conclusion.tex`

**Interfaces:**
- Consumes: Task 1 files and the Task 3 run IDs (commit message of Task 3).

Source map:

| Report place | Source |
|---|---|
| `tab:metrics`; abstract, discussion and conclusion F1/FP/FN (abstract and conclusion quote the integer rows; expected DT 2/14, XGB 3/13) | `outputs/metrics/comparison_test.csv` |
| "33,463 test flows/rows" everywhere | `preprocess_summary.json` `split_sizes.test` (= `parity.json` `n`) |
| depth sentence, table labels "(d6)", "d4", abstract "depth 6 / depth 4" | `outputs/metrics/depth_selection.json` |
| "387 nodes", "`roots[1..20]`" | `models/kernel_model.json` `meta.n_nodes`, `meta.xgb_trees` |
| importance paragraph, "about 99 %", "payload-size rule" | `outputs/metrics/feature_importance.md` |
| parity sentence | `outputs/metrics/parity.json` |
| number of kernel tests (33), `SS_DOCKER_IDS` caption | last line of `outputs/kernel/kernel_tests.log` |
| program size (5,632 / 3,241 B; section verify, `SS_K_2` caption, discussion) | `outputs/kernel/prog_sizes.json` |
| `tab:timing`, discussion ns values | `outputs/kernel/timing.json` |
| `tab:live` rows and caption, "118 flows each", "5 to 7 packets" | new `*_summary.json`: Packets = `ST_PKTS`, Classified = `flows_classified`, Malicious = `flows_malicious`, Drops = `ST_DROP`, Blocks = `ST_BLOCKS_ADDED`, Untracked = `ST_NOT_TRACKED`; packet range from `pkts` in the ALL run's `.jsonl` |
| filter demo paragraph, abstract "55 packets" | stub run `*_summary.json` |
| replay pool "1,000 flows (500 benign, 500 DDoS)" | `outputs/run.log` line `replay pool:` |
| "A kernel test replays 50 DDoS and 50 benign flows" | `outputs/kernel/replay_summary.json` |
| `tab:replay`; abstract/conclusion "60 replayed … 30 DDoS … 30 benign" (quote the first replay run) | the three new `*_ALL_replay.json` (command below) |
| captions `SS_K_3`, `SS_K_4`, `SS_K_5` | the new pictures |
| Task 3 status line sentence | `SS_T3_3` |
| livecsv run date and `tab:livecsv` | `outputs/live_csv/lab4_live_{DT,XGB,ALL}_summary.json` (`rows_read`, `rows_classified`, `rows_skipped`, `counts.final`, `kernel_python_agreement`); date = file date |

Replay counts (`retvals` value 1 is `XDP_DROP`):
~~~bash
python3 - outputs/realtime/<ID1>_ext0_ALL outputs/realtime/<ID2>_ext0_ALL outputs/realtime/<ID3>_ext0_ALL <<'EOF'
import json, sys
for base in sys.argv[1:]:
    c = {}
    for e in json.load(open(base + '_replay.json')):
        n = c.setdefault(e['label'], [0, 0]); n[0] += 1; n[1] += 1 in e['retvals']
    print(base.rsplit('/', 1)[-1][:15], 'DDoS replayed/dropped', c.get('DDoS'), 'BENIGN replayed/dropped', c.get('BENIGN'))
EOF
~~~

- [ ] **Step 1: Print all sources once**: the files of the source map plus the replay command; keep the output open while editing.
- [ ] **Step 2: task2_cycle.tex, sections int, training, verify.** Node count and roots range; validation F1 per depth and the selected depths; `tab:metrics` rows, row labels with the selected depths, caption test size; importance paragraph; parity sentence; kernel test count and the `SS_DOCKER_IDS` caption; "Size and cost" with `prog_sizes.json` and `tab:timing` (keep "the 20 XGBoost trees are the most expensive step" only if `classify_fin_XGB` > `classify_fin_DT`).

  Check: the depths in the row labels equal `selected` in `depth_selection.json`, and the node count equals `meta.n_nodes`.
- [ ] **Step 3: Section live.** `tab:live` rows and caption run IDs; "118 flows each" and "5 to 7 packets" from the data; filter demo paragraph (drops and blocks from the stub summary; "blocked a second time" only if `ST_BLOCKS_ADDED` is 2).
- [ ] **Step 4: Section replay and the Lab 3 comparison.** Pool size; kernel test replay counts; three `tab:replay` rows and the caption glob. If a DDoS flow passed or a benign flow was dropped, add one sentence: its packet count and the DT and XGB verdicts from the `.jsonl` row with that `src_ip` (F9: a real model miss). In section training replace "keep the F1 within about 0.001 of the 59-feature models of Lab 3 (XGBoost F1 1.0000 there)" with the new F1 values and the remark that Lab 3 used another test split (no kernel dedup), so the scores are not directly comparable.
- [ ] **Step 5: Section proof captions.** `SS_K_2` sizes; `SS_K_3` names `never_block` among the maps plus mode, trees and root node as shown; `SS_K_4` includes `ST_BLOCKS_SKIPPED` = 0; `SS_K_5` example key and address from Task 3 (`python3 -c "import socket,struct; print(socket.inet_ntoa(struct.pack('<I', KEY)))"`).
- [ ] **Step 6: Section livecsv.** Run date, `tab:livecsv` rows, `SS_LIVE_3` caption matching the log line in the picture. A Malicious row is reported as a false positive, not hidden.
- [ ] **Step 7: task3_ui.tex.** The status line numbers from `SS_T3_3`.
- [ ] **Step 8: abstract.tex, discussion.tex, conclusion.tex.** Same values as the chapters. If the two payload features no longer carry at least 95 % of the importance in both models, rewrite the "payload-size rule" paragraph, the last sentence of the abstract and of the conclusion to say what `feature_importance.md` shows. Apply the Lab 3 rewording of Step 4 to "What the results show".
- [ ] **Step 9: Run Task 5 Step 3a now.** Expected: no output.
- [ ] **Step 10: Commit.**
  ~~~bash
  git add Lab4/report/chapters Lab4/report/includes/abstract.tex
  git commit -m "Lab4 report: numbers, tables and captions from the retrained models"
  ~~~

### Task 5: README results, PDF build, final sweep

**Files:**
- Modify: `Lab4/README.md` (section "Results" only)
- Modify: `Lab4/report/G8.Report4.pdf` (rebuilt)

**Interfaces:**
- Consumes: Task 4 source map and the edited chapters.

- [ ] **Step 1: README "Results".** Same sources as Task 4: test size, metrics table, error count per model (FP + FN), node count, parity, kernel test count, importance table, timing and sizes, live-run table with the new run IDs, live CSV line. Delete the sentence "These kernel numbers were re-measured on 2026-12-08 … (`G8.Report4.pdf`: 5,664 B / 3,263 B and the earlier timings)."
- [ ] **Step 2: Build the PDF.** The mount must be `Lab4/`, not `report/`, because the report reads `../SS/*.png` and `../xdp/lab4_xdp.bpf.c`.
  ~~~bash
  docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/lab4 -w /lab4/report \
    texlive/texlive:latest latexmk -r latexmkrc_2 thesis.tex
  cp report/thesis.pdf report/G8.Report4.pdf
  ~~~
  Expected: exit 0 and `report/thesis.pdf` (git-ignored). The image is several GB on the first pull. On failure read `report/thesis.log` (kept when the build fails) and fix the cause before going on.
- [ ] **Step 3: Final checks.**
  ~~~bash
  # a) no stale value of the old report
  grep -rnE "33,463|33,462|156,157|19,202|14,261|5,664|3,263|18 passing|18 passed|20261125|20261126|2026-12-06" report/chapters report/includes README.md
  # b) every screenshot the report uses exists
  grep -ohE "SS_[A-Z0-9_]+" report/chapters/*.tex | sort -u | while read -r n; do [ -f "SS/$n.png" ] || echo "missing $n"; done
  # c) the listings still start at the right lines
  sed -n '129p;368p;417p' xdp/lab4_xdp.bpf.c
  ~~~
  Expected: (a) and (b) print nothing; (c) prints `/* Purpose: walk one tree …`, `expiry = bpf_map_lookup_elem(&blocklist, &p.key.saddr);`, `if (verdict == V_MALICIOUS) {`.
- [ ] **Step 4: Read the PDF page by page.** No "Screenshot … pending" box, Listing 1 shows `walk_tree` with `int *err`, Listing 2 shows the blocklist check and the `never_block` branch, all tables filled, the figure list matches.
- [ ] **Step 5: Commit.**
  ~~~bash
  git add Lab4/README.md Lab4/report/G8.Report4.pdf
  git commit -m "Lab4: README results and rebuilt G8.Report4.pdf after report sync"
  ~~~

## Part B: Lab 3

### Task 6: Task 4 wording in the Lab 3 READMEs

**Files:**
- Modify: `Lab3/README.md:10,160`
- Modify: `Lab3/xdp/README.md:8,38,66`

**Interfaces:** none.

- [ ] **Step 1: `Lab3/README.md`.** Line 10 ("What we built (Tasks 4 and 5)"): Task 4 is the per-source rate limiter in the kernel (XDP) that drops packets above a per-sender rate ([xdp/ratelimit/README.md](xdp/ratelimit/README.md)), Task 5 the `xdp-tools` build; one clause that a simpler blocklist filter is included as an extra example ([xdp/README.md](xdp/README.md)). Line 160 ("Task 4: two small XDP programs …"): Task 4 is the rate limiter; the blocklist filter is an extra example, not part of the report.
- [ ] **Step 2: `Lab3/xdp/README.md`.** Line 8: "What we built (Task 4)" names the rate limiter in [ratelimit/](ratelimit/README.md) (used in the report) and calls `xdp_filter.c` an extra example. Line 38 table row: "The blocklist filter program (extra example, not in the report)". Line 66: the heading "Task 4: the blocklist filter on lo" becomes "Extra example: the blocklist filter on lo" (keep `lo` as inline code). Lines 40 and 193 already call the rate limiter Task 4; keep them.
- [ ] **Step 3: Check.**

  Run: `grep -nE "Task 4" Lab3/README.md Lab3/xdp/README.md | grep -viE "rate ?limit"`
  Expected: no output (every remaining "Task 4" names the rate limiter).
- [ ] **Step 4: Commit.**
  ~~~bash
  git add Lab3/README.md Lab3/xdp/README.md
  git commit -m "Lab3 READMEs: the rate limiter is Task 4, xdp_filter.c an extra example"
  ~~~

## Part C: Cleanup (optional, recommended)

### Task 7: AI leftovers in Lab 3 comments

**Files:**
- Modify: `Lab3/script/comparison.py:28`, `Lab3/script/plot_utils.py:22`, `Lab3/script/plots_confusion.py:24`, `Lab3/script/plots_metrics.py:4`, `Lab3/script/run_report.py:3`

**Interfaces:** none (comments and docstrings only; no code line changes).

- [ ] **Step 1: Reword.**
  - `comparison.py:28` comment → `# scores as 4-decimal values; times need fewer`
  - `plot_utils.py:22` comment → `# scores as decimals, not percent`
  - `plots_confusion.py:24` comment → `# row-normalised rates as 0.9999`
  - `plots_metrics.py:4` docstring: drop ` (user decision)`
  - `run_report.py:3` docstring: "The file is built in order so it can be handed to an LLM for verification:" → "The file is built in a fixed order so it can be checked section by section:"
- [ ] **Step 2: Check.**

  Run: `grep -rnwEi "user decision|LLM" Lab3/script; python3 -m py_compile Lab3/script/{comparison,plot_utils,plots_confusion,plots_metrics,run_report}.py && echo compiled`
  Expected: only `compiled`.
- [ ] **Step 3: Commit.**
  ~~~bash
  git add Lab3/script
  git commit -m "Lab3: neutral wording in comments"
  ~~~

### Task 8: Remove files the submission does not need

**Files:**
- Delete: `Lab3/xdp/_archive_full_version/`, `Lab3/xdp/docs/`, `Lab2/report/presentation/build_deck.js`, `Lab3/report/ppt/build_deck.js`
- Keep (user decision): `Lab4/report/ppt/build_deck.js`, `Lab5/`
- Modify: `Lab3/xdp/README.md` (table rows `docs/` and `_archive_full_version/`), `Lab2/README.md` (section "Rebuild the report and slides (optional)", Troubleshooting)

**Interfaces:** none.

- [ ] **Step 1: Lab 3 archive and notes.** `git rm -r -q Lab3/xdp/_archive_full_version Lab3/xdp/docs`; delete the two table rows in `Lab3/xdp/README.md` ("What's in this folder") that link `docs/` and `_archive_full_version/`.
- [ ] **Step 2: Lab 2 and Lab 3 deck generators.** `git rm -q Lab2/report/presentation/build_deck.js Lab3/report/ppt/build_deck.js`. In `Lab2/README.md`: heading becomes "Rebuild the report (optional)", remove the slides paragraph and its `node build_deck.js` code block, and remove the Troubleshooting row for `node build_deck.js`. The `.pptx` files stay.
- [ ] **Step 3: Check for broken references.**

  Run: `grep -rnE "build_deck|_archive_full_version|\(docs/\)|xdp/docs" README.md Lab2 Lab3 Lab4 --include=*.md --include=*.sh --include=*.tex`
  Expected: only `Lab4/report/ppt/Presentation.md:6` (the Lab 4 generator stays).
- [ ] **Step 4: Commit.**
  ~~~bash
  git add -u Lab2 Lab3
  git commit -m "Remove archive, notes and deck generators not needed in the submission"
  ~~~

## Follow-ups (not in this plan)

- Lab 4 deck (`report/ppt/`, talk on 16 December 2026 per `Presentation.md`): update numbers and screenshots from the synced report with `build_deck.js` (kept).
- Lab 1 final report (teammate's item 6): skipped by the user.
- Push the branch `lab4-report-sync` and open a PR only when the user asks.
