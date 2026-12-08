#!/usr/bin/env bash
# Lab 4 end-to-end: train kernel models, test, build the XDP object and the IDS image, run the Docker stack.
# Needs Docker (no sudo: the user is in the docker group). Task 1 needs sudo and is printed at the end.
set -euo pipefail
CALLER_PWD=$PWD  # a user-given CSV path is relative to where the user ran the script
cd "$(dirname "${BASH_SOURCE[0]}")"

usage() { echo "usage: bash run.sh [--quick] [CSV]" >&2; exit 2; }
QUICK=0
INPUT=""
for arg in "$@"; do
  case "$arg" in
    --quick) QUICK=1 ;;
    -*) usage ;;
    *) [ -z "$INPUT" ] || usage; INPUT=$arg ;;
  esac
done
if [ -n "$INPUT" ]; then
  case "$INPUT" in /*) ;; *) INPUT=$CALLER_PWD/$INPUT ;; esac
  if [ ! -f "$INPUT" ]; then
    echo "CSV not found: $INPUT" >&2
    exit 1
  fi
fi

# Quick mode keeps models and outputs apart from the tracked ones; docker-compose.yml mounts these two.
if [ "$QUICK" = 1 ]; then MODELS=models_quick; OUT=outputs_quick; else MODELS=models; OUT=outputs; fi
LAB4_MODELS=./$MODELS
LAB4_OUT=./$OUT
export LAB4_MODELS LAB4_OUT

# CSV classified in the kernel at step 7 (training always uses the Friday CSV or the fixture).
if [ -z "$INPUT" ]; then
  if [ "$QUICK" = 1 ]; then INPUT=tests/fixtures/sample_ddos.csv; else INPUT=Friday-WorkingHours-Afternoon-DDos.csv; fi
fi

# Warn (never fail) if the host module br_netfilter makes the host firewall drop the client's requests.
# LAB4_BRNF_PATH overrides the file for testing.
check_br_netfilter() {
  local f=${LAB4_BRNF_PATH:-/proc/sys/net/bridge/bridge-nf-call-iptables}
  if [ -r "$f" ] && [ "$(cat "$f")" = 1 ]; then
    echo "WARNING: net.bridge.bridge-nf-call-iptables=1 (br_netfilter is loaded)." >&2
    echo "  The client's requests will time out before they reach the IDS. Run this once (needed after every reboot):" >&2
    echo "  sudo sysctl -w net.bridge.bridge-nf-call-iptables=0" >&2
  fi
}

# Files written by the privileged container are chowned to this user.
LAB4_UID=$(id -u)
LAB4_GID=$(id -g)
export LAB4_UID LAB4_GID

# The Friday CSV is needed for training (full mode) or as the classify input; --quick on the fixture skips it.
CSV=Friday-WorkingHours-Afternoon-DDos.csv
if [ "$QUICK" = 0 ] || [ "$INPUT" = "$CSV" ] || [ "$(realpath "$INPUT")" = "$(realpath -m "$CSV")" ]; then
  if [ ! -f "$CSV" ] || head -c 24 "$CSV" | grep -q '^version https://git-lfs'; then
    echo "$CSV is missing or a git-lfs pointer; run: git lfs pull" >&2
    exit 1
  fi
fi
check_br_netfilter

echo "== 1/9 Environment"
[ -d .venv ] || uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt

echo "== 2/9 Train the kernel models (DT + XGBoost), export, parity check"
if [ "$QUICK" = 1 ]; then
  .venv/bin/python script/train.py --csv tests/fixtures/sample_ddos.csv --out outputs_quick --models-dir "$MODELS"
else
  .venv/bin/python script/train.py
fi

echo "== 3/9 Unit tests"
if [ "$QUICK" = 1 ]; then
  .venv/bin/pytest -m "not e2e and not kernel and not docker" -q
else
  .venv/bin/pytest -m "not kernel and not docker" -q
fi

echo "== 4/9 Build the XDP object on the host (optional, no root)"
# The IDS image compiles the same object in its build stage, so a host without clang can skip this.
if command -v clang >/dev/null 2>&1; then
  make -C xdp
else
  echo "clang not found: skipping the host build (the IDS image builds the XDP object itself)"
fi

echo "== 5/9 Build the IDS image"
docker compose build ids

echo "== 6/9 Kernel tests (BPF_PROG_TEST_RUN inside the IDS image)"
mkdir -p "$OUT/kernel"
docker run --rm --privileged -e LAB4_UID -e LAB4_GID -v "$PWD/$MODELS:/lab4/models:ro" \
  -v "$PWD/$OUT:/lab4/outputs" lab4-ids:latest \
  python3 -m pytest tests/test_kernel.py -m kernel -q 2>&1 | tee "$OUT/kernel/kernel_tests.log"

CSV_ABS=$(realpath "$INPUT")
NAME=$(basename "$INPUT")
NAME=${NAME%.*}
echo "== 7/9 Classify $INPUT in the kernel (DT + XGBoost via classify_test)"
docker run --rm --privileged -e LAB4_UID -e LAB4_GID -v "$PWD/$MODELS:/lab4/models:ro" \
  -v "$PWD/$OUT:/lab4/outputs" -v "$CSV_ABS:/data/input.csv:ro" lab4-ids:latest \
  python3 script/csv_kernel.py --csv /data/input.csv --name "$NAME" --model ALL

echo "== 8/9 Docker stack, Task 4 check, 10 s agent run"
check_br_netfilter
docker compose up -d
sleep 5
bash docker/task4_check.sh
docker compose exec -T ids python3 script/agent.py --iface ext0 --model ALL --timespan 10

echo "== 9/9 Done"
echo "Kernel CSV verdicts: $OUT/live_csv/${NAME}_ALL.csv"
echo "Task 3 UI (host only): http://172.28.0.2:8080"
echo "Stop the stack: docker compose down"
echo "Task 1 needs sudo (see xdp_tools/README.md): sudo bash xdp_tools/task1_demo.sh 2>&1 | tee xdp_tools/logs/task1_demo.log"
