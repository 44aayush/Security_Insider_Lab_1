# Lab 3: Teaching computers to spot DDoS attacks

This lab trains eight different programs to tell normal network traffic from a flood attack, compares how well they do, and then shows how Linux can block such a flood at the network card.

## In plain words

- **The problem:** a DDoS attack floods a server with so much fake traffic that real users cannot get through. We want to detect it automatically.
- **What we built (Tasks 1 to 3):** we trained 8 models on real recorded traffic (the CIC-IDS2017 "Friday DDoS" file). Five are classical machine-learning models and three are neural networks. Then we compared them.
- **What came out:** all 8 models are very good (at least 98.9 % correct on data they had never seen). The best one, XGBoost, made no mistakes on the test data. The weakest, Gaussian Naive Bayes, raised the most false alarms.
- **What we built (Tasks 4 and 5):** Task 4 is a rate limiter that runs inside the Linux kernel (XDP) and drops packets when a sender goes above its allowed rate ([xdp/ratelimit/README.md](xdp/ratelimit/README.md)). Task 5 is a build of the official `xdp-tools` kit. A simpler blocklist filter is included as an extra example ([xdp/README.md](xdp/README.md)).

### Words used here

| Word | Meaning |
|---|---|
| DDoS | An attack where many packets are sent to overload a target |
| Flow | One conversation between two computers (a group of packets), described by numbers such as duration and packet count |
| Dataset | The recorded flows we learn from. Each flow is labelled BENIGN (normal) or DDoS (attack) |
| Classifier / model | A program that learns from labelled examples and then labels new flows |
| Classical models | Gaussian Naive Bayes, Logistic Regression, K-Nearest Neighbors (KNN), Random Forest, XGBoost |
| Neural networks | MLP, LSTM and 1D-CNN, built with PyTorch |
| Train / validation / test | The data is split 70 % / 15 % / 15 %. Models learn on train; validation drives early stopping and the few settings we chose; test scores are reported for every run (they were also visible while we tuned, see the report) |
| ROC-AUC | A score from 0 to 1 for how well a model ranks attacks above normal flows. 1 is perfect |
| XDP | A very early checkpoint in the Linux network path where a small program can drop packets |

## What's in this folder

| Path | What it is |
|---|---|
| [run.sh](run.sh) | One command that sets up, trains, tests and builds everything |
| [requirements.txt](requirements.txt) | The list of Python packages needed |
| `Friday-WorkingHours-Afternoon-DDos.csv` | The dataset (stored with Git LFS, see below) |
| [script/](script/) | The Python code. `main.py` is the entry point |
| [tests/](tests/) | Automatic tests |
| [outputs/](outputs/) | Results of the full run: tables, figures, logs |
| [outputs/runs/](outputs/runs/) | Text logs of extra runs (kept as evidence) |
| [xdp/](xdp/) | Tasks 4 and 5: XDP programs and xdp-tools |
| [report/](report/) | The written report and the slides |
| [Security_Insider_lab_3.pptx](Security_Insider_lab_3.pptx) | The task description from the course |

## Before you start

Open a terminal (Ubuntu: press **Ctrl+Alt+T**). Run every command from this lab folder (`Lab3`), for example `cd Security_Insider_Lab_1/Lab3`.

- [ ] **uv** (installs Python for you). Check: `uv --version`. You should see a version number. If not, see <https://docs.astral.sh/uv/>.
- [ ] **Git LFS** and the real dataset. The CSV is a large file. Check: `head -c 24 Friday-WorkingHours-Afternoon-DDos.csv`. If you see the text `version https://git-lfs`, it is only a placeholder. Fix: `git lfs pull`. Afterwards the file is about 77 MB (`ls -lh Friday-WorkingHours-Afternoon-DDos.csv`).
- [ ] **Only for the XDP part:** `clang`, `bpftool` and friends. Check: `clang --version`. The install line is in [xdp/README.md](xdp/README.md). Without clang, `run.sh` simply skips the XDP build.

## Run it

**Quick path, one command:**

```bash
bash run.sh
```

It does five things: creates a Python 3.12 environment in `.venv`, trains and compares all 8 models, runs the tests, builds the XDP programs (if clang is present), and prints a short note. It also regenerates the plain-text run log `outputs/run_report.txt`. Before training, `main.py` deletes the old figures, `figures/INDEX.md` and comparison tables under the output folder, so a partial run never lists stale figures. It never uses `sudo`.

> [!TIP]
> Just want to see that it works? Run `bash run.sh --quick`. It trains for 1 epoch only, skips the long tests and writes to `outputs_quick/`.

> [!IMPORTANT]
> A full `bash run.sh` **overwrites the tracked results in `outputs/`**. A `--quick` run writes to `outputs_quick/`, which Git ignores, so your tracked results stay untouched.

### Step by step (manual)

1. **Create the environment.** This installs Python 3.12 into a `.venv` folder.
   ```bash
   uv venv --python 3.12 .venv
   ```
   You should see: a line saying the virtual environment was created.

2. **Install the packages** (CPU version of PyTorch, no GPU needed).
   ```bash
   uv pip install --python .venv/bin/python -r requirements.txt --torch-backend=cpu
   ```
   You should see: a list of installed packages and no error.

3. **Train and compare all 8 models.**
   ```bash
   .venv/bin/python script/main.py
   ```
   You should see: log lines per model, then the comparison tables. Results appear in `outputs/`. A few minutes on an ordinary computer.

4. **Optional: only some models.** Keys are `gnb`, `lr`, `knn`, `rf`, `xgb` (classical) and `mlp`, `lstm`, `cnn` (neural).
   ```bash
   .venv/bin/python script/main.py --models gnb lr rf
   ```
   Note that this overwrites the tables in `outputs/` with a smaller comparison. To keep `outputs/` safe, add `--out outputs_test` (any folder named `outputs_*` is git-ignored).

5. **Optional: smoke run** on a tiny sample file (seconds).
   ```bash
   .venv/bin/python script/main.py --csv tests/fixtures/sample_ddos.csv --epochs 1 --out outputs_smoke
   ```

6. **Run the tests.** Fast tests first, then the end-to-end tests that read the whole dataset.
   ```bash
   .venv/bin/python -m pytest -m "not e2e" -q
   .venv/bin/python -m pytest -m e2e -q
   ```
   You should see: `passed` at the end.

Other options of `main.py`: `--csv` (input file), `--out` (output folder), `--epochs N` (max training rounds of the neural networks), `--device cpu|cuda|auto`, `--log-txt FILE` (one shareable text report).

## Results

### How the data was cleaned (from `outputs/metrics/preprocess_summary.json`)

| Step | Number |
|---|---|
| Rows in the raw file | 225,745 (DDoS 128,027, BENIGN 97,718) |
| Rows removed: infinite or missing values | 34 |
| Rows removed: exact duplicates | 2,629 |
| Columns removed: constant (same value everywhere) | 10 |
| Columns removed: identical copies of another column | 9 |
| Rows after cleaning | 223,082 (DDoS 128,014, BENIGN 95,068) |
| Measurement columns after cleaning | 59 |
| Train / validation / test rows | 156,157 / 33,462 / 33,463 |

### Model comparison on the test data (from `outputs/metrics/comparison_test.csv`)

"Attack" (DDoS) counts as the positive case. **FP** (false positives) = normal traffic wrongly flagged as an attack. **FN** (false negatives) = attacks that were missed.

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | FP | FN |
|---|---|---|---|---|---|---|---|
| XGBoost | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0 | 0 |
| Random Forest | 0.9999 | 1.0000 | 0.9998 | 0.9999 | 1.0000 | 0 | 3 |
| K-Nearest Neighbors | 0.9998 | 0.9999 | 0.9997 | 0.9998 | 0.9999 | 1 | 5 |
| MLP | 0.9995 | 0.9997 | 0.9994 | 0.9995 | 1.0000 | 6 | 12 |
| LSTM | 0.9990 | 0.9992 | 0.9992 | 0.9992 | 1.0000 | 16 | 16 |
| 1D-CNN | 0.9990 | 0.9993 | 0.9990 | 0.9991 | 1.0000 | 13 | 20 |
| Logistic Regression | 0.9980 | 0.9977 | 0.9988 | 0.9983 | 0.9999 | 44 | 23 |
| Gaussian Naive Bayes | 0.9895 | 0.9832 | 0.9986 | 0.9909 | 0.9880 | 327 | 26 |

How to read it: for all columns except FP and FN, closer to 1 is better. The test set has 33,463 flows (19,202 attacks and 14,261 normal), so a model with 327 FP raised a false alarm on about 2 of every 100 normal flows, while XGBoost raised none. All models score so high that the FP and FN counts are the best way to tell them apart.

### Which figure shows what

All figures are in [outputs/figures/](outputs/figures/) (PNG, and PDF with the same name).

| Figure | What it shows |
|---|---|
| [comparison_table.png](outputs/figures/comparison_table.png) | The table above as a picture |
| [metrics_bar_grouped.png](outputs/figures/metrics_bar_grouped.png) | Accuracy, Precision, Recall and F1 for each model as bars |
| [metrics_heatmap.png](outputs/figures/metrics_heatmap.png) | All scores in one colour grid |
| [errors_bar.png](outputs/figures/errors_bar.png) | FP and FN per model (the clearest difference between models) |
| [roc_test.png](outputs/figures/roc_test.png) | ROC curves: the closer to the top-left corner, the better |
| [roc_test_zoom.png](outputs/figures/roc_test_zoom.png) | The same curves zoomed into the top-left corner |
| [roc_test_logx.png](outputs/figures/roc_test_logx.png) | ROC curves with a log axis, showing behaviour at very few false alarms |
| [confusion_grid_counts.png](outputs/figures/confusion_grid_counts.png) | For each model: how many flows were right and wrong, in counts |
| [confusion_grid_normalized.png](outputs/figures/confusion_grid_normalized.png) | The same as rates between 0 and 1 |
| [time_bar.png](outputs/figures/time_bar.png) | How long each model took to train and to predict |
| [dl_history_grid.png](outputs/figures/dl_history_grid.png) | Learning curves of the three neural networks (lower loss is better) |
| [dl_history_overlay.png](outputs/figures/dl_history_overlay.png) | Validation loss of the neural networks on one chart |

Other variants (radar, dot plot, one confusion matrix per model, ROC per model family) are in the same folder.

## Tasks 4 and 5: XDP (needs sudo)

- **Task 4:** the rate limiter. It limits how many packets each sender may send per second ([xdp/ratelimit/README.md](xdp/ratelimit/README.md)). The blocklist filter is an extra example and is not part of the report ([xdp/README.md](xdp/README.md)).
- **Task 5:** download, build and check the `xdp-tools` kit ([xdp/README.md](xdp/README.md)).

> [!IMPORTANT]
> Building needs no root, and `run.sh` does it for you. Attaching programs to a network interface needs `sudo`, so you run those commands yourself. Both READMEs explain the safe way and how to clean up.

## Optional: run on a Windows PC with an NVIDIA GPU

Only needed if you want the neural networks trained on a GPU. `run.sh` does not work on Windows, so use these commands in PowerShell or Git Bash, from the `Lab3` folder.

1. **Check the GPU driver.** You should see your GPU and a "CUDA Version". No separate CUDA install is needed.
   ```bash
   nvidia-smi
   ```
2. **Install uv** (PowerShell; close and reopen the terminal afterwards).
   ```powershell
   powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
   ```
3. **Fetch the real dataset** (Git LFS).
   ```bash
   git lfs install
   git lfs pull
   ```
4. **Create and activate the environment.**
   ```bash
   uv venv --python 3.12 .venv
   ```
   Then activate it: PowerShell `.venv\Scripts\Activate.ps1`, Git Bash `source .venv/Scripts/activate`.
5. **Install packages with the matching GPU build of PyTorch.** The option `--torch-backend=auto` reads your driver.
   ```bash
   uv pip install -r requirements.txt --torch-backend=auto
   ```
6. **Check that PyTorch sees the GPU.**
   ```bash
   python -c "import torch; print(torch.__version__, torch.cuda.is_available(), torch.cuda.get_device_name(0))"
   ```
   You should see `True` and the name of your GPU.
7. **Run everything on the GPU.** Results go to `outputs_gpu/`, which Git ignores (every `outputs_*` folder is ignored), so the tracked `outputs/` is not overwritten.
   ```bash
   python script/main.py --device cuda --log-txt outputs_gpu/run_report.txt --out outputs_gpu
   ```
   In PowerShell you may write the paths with backslashes.

Common problems:

| Symptom | Fix |
|---|---|
| `torch.cuda.is_available()` is False | A CPU-only PyTorch is installed or the driver is old. Update the driver, then run `uv pip install -r requirements.txt --torch-backend=cu128 --reinstall-package torch` |
| CUDA out of memory | Close other GPU programs, or run with `--device cpu` |
| PowerShell refuses `Activate.ps1` | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, then retry |
| `python` opens the Microsoft Store | Call `.venv\Scripts\python.exe` (Git Bash: `.venv/Scripts/python`) directly, or switch off the python "App execution aliases" in Windows settings |
| Git Bash: `source .venv/Scripts/activate` fails | Check that `.venv/Scripts/` exists, or call `.venv/Scripts/python` directly |
| The CSV is only a few lines of text | It is a Git LFS placeholder. Run `git lfs pull` |

## Troubleshooting

| Symptom | Fix |
|---|---|
| `run.sh` says the CSV is "missing or a git-lfs pointer" | Run `git lfs pull` and try again |
| `uv: command not found` | Install uv (<https://docs.astral.sh/uv/>), then open a new terminal |
| "clang not found: skipping the XDP build" | Harmless. Install the packages from [xdp/README.md](xdp/README.md) if you want the XDP part |
| Results differ slightly in the last decimals from the table | Normal for the neural networks and some solvers on a different computer or on a GPU |
| Worried about overwriting results | Use `bash run.sh --quick` or add `--out outputs_mine` |

## Read more

- Report: [report/G8.Report3.pdf](report/G8.Report3.pdf). To rebuild it from the LaTeX source: `cd report && latexmk -r latexmkrc_2 -jobname=thesis thesis.tex`.
- Slides: [report/ppt/G8.Lab3.Presentation.pptx](report/ppt/G8.Lab3.Presentation.pptx). Rebuilding the slides needs `pptxgenjs` and an optional theme file (set `PPTX_THEME_JS`, or place `report/ppt/apply_theme.js`); without it the deck builds unstyled.
- Task description: [Security_Insider_lab_3.pptx](Security_Insider_lab_3.pptx)
- Raw logs of the full run: [outputs/run_report.txt](outputs/run_report.txt)
