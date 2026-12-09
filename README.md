# SecInsiderLab-1

Course: Security Insider Lab I, University of Passau, WiSe 26/27. Group G8.

## Contributors
- Aayush Kapoor
- Justlyn Kaniyanthara Jhonson

## Table of Contents

| Lab | Title | Description | README | Task spec |
|---|---|---|---|---|
| 1 | Networking Basics, Monitoring Tools, Network Attacks and Defense, and Machine Learning | Research and Wireshark measurements, attack and defense survey | [Lab1/README.md](Lab1/README.md) | [Lab1/lab-1.pdf](Lab1/lab-1.pdf) |
| 2 | Machine Learning for Network Attack Detection | Pipelines on CICIDS2017 (Friday DDoS) | [Lab2/README.md](Lab2/README.md) | [Lab2/lab-2.pptx](Lab2/lab-2.pptx) |
| 3 | Training ML and DL models for DDoS detection | 5 classical and 3 neural models compared; XDP blocklist and rate limiter | [Lab3/README.md](Lab3/README.md) | [Lab3/Security_Insider_lab_3.pptx](Lab3/Security_Insider_lab_3.pptx) |
| 4 | DDoS defense with eBPF/XDP | In-kernel flow features, DT/XGBoost classification and source blocking in one XDP program; Docker test stack and web UI | [Lab4/README.md](Lab4/README.md) | [Lab4/Lab-4.pptx](Lab4/Lab-4.pptx) |

## Quick start

```bash
git clone https://github.com/44aayush/Security_Insider_Lab_1.git && cd Security_Insider_Lab_1
git lfs pull
bash Lab2/run.sh
bash Lab3/run.sh --quick
bash Lab4/run.sh --quick   # leaves the Docker stack up (stop with docker compose down in Lab4)
```

## Requirements

- Linux, [uv](https://docs.astral.sh/uv/), git-lfs
- Lab 3 XDP extras: clang, llvm, libbpf-dev, gcc-multilib, bpftool, iproute2 (attaching needs sudo)
- Lab 4: Docker Engine 28.1+ with the Compose plugin (user in the docker group), make, clang, libbpf-dev; xdp-tools for Task 1 only. If br_netfilter is loaded, set net.bridge.bridge-nf-call-iptables=0 before compose up

## License

See [LICENSE](LICENSE).
