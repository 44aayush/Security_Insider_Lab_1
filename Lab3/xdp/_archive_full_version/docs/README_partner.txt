Lab 3 - Tasks 4 and 5 (eBPF/XDP rate limiter, xdp-tools)    Group 8
=====================================================================

ARCHIVED: this is the earlier, larger version of Tasks 4 and 5. It is not used in
the report. The current version is in ../../ratelimit/ and ../../xdp-tools/.

Start here: Lab3_Tasks4-5_Walkthrough.pdf (in this folder; 24 pages: what was done,
how, and why, including every problem we hit and how it was fixed).

../ratelimit/
  xdp_ratelimit.bpf.c/.h   kernel-side XDP program: per-source-IP fixed-window rate
                           limiter + allow/block lists (BPF maps rl_state, rl_config,
                           rl_block, rl_allow, rl_stats)
  xdp_ratelimit_user.c     libbpf loader: attach (skb/native), set limit, live stats
  Makefile                 build:  make     (needs clang, llvm, libbpf-dev, bpftool)
  README.md                how to build and run this version
  run_demo.sh              full demo in throw-away network namespaces:
                           sudo ./run_demo.sh   (phases 0-8, writes logs/demo.log)
  logs/demo.log            the successful run of this version
  figures/                 architecture diagram + the script that draws it
  screenshots/             full-screen screenshots of the demo (original_full/)

  Key results (logs/demo.log):
    baseline, no XDP     331,744 SYNs sent -> 331,745 reached victim
    XDP generic (skb)    679,608 sent -> 500 reached (100 pps x 5 s), benign ping 25/25
    XDP native           613,271 sent -> 500 reached
    iproute2 load        383,335 sent -> 300 reached (3 s)
    block-list           attacker 0/5 pings, benign 5/5
    verifier accepted: 2208 B xlated, 1257 B jited

../xdp-tools/
  install_and_verify.sh    sudo ./install_and_verify.sh  - install + functional test
                           (xdp-filter drops a source IP on a veth, then lets it pass)
  logs/install_verify.log  ALL CHECKS PASSED

../report_images/          cropped screenshots and the pipeline diagram
report_extract/            (in this folder) report pages 11-19 (Tasks 4 and 5) + their LaTeX sources
