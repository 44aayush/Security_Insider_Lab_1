#!/bin/bash
# IDS container entrypoint: bpffs, NAT towards the back network, then run the command.
set -euo pipefail

mountpoint -q /sys/fs/bpf || mount -t bpf bpf /sys/fs/bpf

# Only in the compose topology; plain "docker run" (kernel tests) has no int0.
if ip link show int0 >/dev/null 2>&1; then
    iptables -t nat -C POSTROUTING -o int0 -j MASQUERADE 2>/dev/null \
        || iptables -t nat -A POSTROUTING -o int0 -j MASQUERADE
fi

# The web UI is for the management network only: drop port 8080 on every other interface, so a
# routed probe from the front network cannot reach it.
if ip link show mgmt0 >/dev/null 2>&1; then
    iptables -C INPUT -p tcp --dport 8080 ! -i mgmt0 -j DROP 2>/dev/null \
        || iptables -A INPUT -p tcp --dport 8080 ! -i mgmt0 -j DROP
fi

exec "$@"
