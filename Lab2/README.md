# Lab 2: Detecting DDoS Attacks with Machine Learning

Lab 2 teaches a small program to tell normal network traffic from a DDoS attack, using recorded traffic data.

## In plain words

- **The problem:** In a DDoS attack, huge numbers of requests flood a server so real users cannot get in. We want to spot this automatically.
- **What we built:** A pipeline that cleans a public dataset of network traffic, trains four classifiers on it, and then runs the best one on traffic we recorded ourselves.
- **What came out:** The best model got almost every test flow right (about 99.95 %). On our own recording it raised no alarms.
- **Honest caveat:** Part of this very high score may come from a shortcut in the data. See [Caveat](#caveat-destination-port-is-a-shortcut).

### Words used here

| Word | Meaning |
|---|---|
| DDoS | Many machines flood one target so real users cannot get through. |
| Flow | A summary of one conversation between two computers (who, how many packets, how big, how long). One flow is one row of data. |
| Dataset | A big table of flows collected for research. Ours is CIC-IDS2017, Friday afternoon (DDoS attack plus normal traffic). |
| Feature | One column of a flow, for example "packet length". |
| Label | The right answer for a flow: `BENIGN` (normal) or `DDoS` (attack). |
| Classifier | A program that learns from labelled flows and then guesses the label of new ones. |
| Logistic Regression, Decision Tree | The two kinds of classifier we tried. |
| Precision / Recall | Precision: of the flows flagged as attacks, how many really were. Recall: of the real attacks, how many we caught. |
| F1 | One score (0 to 1) that combines precision and recall. Higher is better. |
| Confusion matrix | A small table counting right and wrong guesses. |

## What's in this folder

| Path | What it is (plain words) |
|---|---|
| [lab-2.pptx](lab-2.pptx) | The task description we were given (the spec). |
| [report/G8.Report2.pdf](report/G8.Report2.pdf) | Our finished report. |
| [report/presentation/G8.Lab2.Presentation.pptx](report/presentation/G8.Lab2.Presentation.pptx) | Our slides. |
| `Friday-WorkingHours-Afternoon-DDos.csv` | The dataset (large file, stored with Git LFS). |
| `task1_lab2.pcapng` | Our own network recording. |
| `task2_lab2.pcap_Flow.csv` | The same recording converted into flows (569 rows), used for the real-time test. |
| `run.sh` | Runs the whole lab with one command. |
| `scripts/` | The four command-line programs (steps below). |
| `src/ddosids/` | The code behind the scripts. |
| `tests/` | Automatic checks that the code works. |
| `artifacts/` | Generated: `clean.parquet` and `split_indices.json` are produced by step 2 (not stored in git); the trained models and selected-feature list stay stored. |
| `outputs/` | Generated: logs, tables and figures for each step. |
| `report/` | Report and slide sources, plus generated LaTeX tables. |
| `SS/` | Screenshots used in the report. |

## Before you start

Open a terminal (Ubuntu: Ctrl+Alt+T) and go to the lab folder. All commands below are run from `Lab2/`.

- [ ] **uv** (installs Python and packages for you). Check: `uv --version`. You should see a version number. If not, see [uv installation](https://docs.astral.sh/uv/).
- [ ] **Python 3.12 via uv.** `uv sync --locked` fetches it automatically if missing. Nothing else to do.
- [ ] **Git LFS data files.** Run `git lfs pull` so the big CSV files are real data and not tiny placeholder files. Check: `head -c 30 Friday-WorkingHours-Afternoon-DDos.csv`. You should see column names such as `Destination Port`, not the text `version https://git-lfs`.

## Run it

**Quick path.** One command does everything below (set-up, all steps, tests):

```bash
bash run.sh
```

You should see each stage announced with `== ... ==` and the tests pass at the end. It stops early with a clear message if the data files are still LFS placeholders.

> [!NOTE]
> A run rewrites the files in `artifacts/`, `outputs/` and `report/tables/`. Git will show them as changed. This is normal.

**Step by step:**

1. **Install the packages** into a private environment (`.venv`).

   ```bash
   uv sync --locked
   ```

   You should see uv installing packages (first time only).

2. **Task 3: clean the data.** Removes broken, duplicate and useless rows and columns, splits the data 70 % train / 30 % test, and picks the 20 most useful features.

   ```bash
   uv run --locked python scripts/task3_preprocess.py
   ```

   You should see every cleaning step with its row count, ending with "223082 rows x 59 features". Writes `artifacts/clean.parquet`, `artifacts/split_indices.json`, `artifacts/selected_features_binary.json` and `outputs/task3/`.

3. **Task 4: train and compare four classifiers.**

   ```bash
   uv run --locked python scripts/task4_train.py
   ```

   You should see one results block per model and a comparison table. Writes `artifacts/models/` and `outputs/task4/` (`comparison.csv`, `metrics.json`, per-model reports and confusion-matrix figures). Each model takes only a few seconds to fit.

4. **Real-time detection.** Feeds the flows of our own recording through the best model, one at a time, and prints a verdict per flow.

   ```bash
   uv run --locked python scripts/realtime_detect.py task2_lab2.pcap_Flow.csv
   ```

   You should see one line per flow (`BENIGN` or `DDoS`) and a summary at the end. Writes `outputs/realtime/predictions.csv` and `outputs/realtime/run_log.txt`. Optional flags: `--rate N` (flows per second, default is as fast as possible) and `--model NAME` (default `binary_dt_default`).

5. **Report tables.** Turns the output files into LaTeX tables for the report (it does not retrain anything).

   ```bash
   uv run --locked python scripts/make_report_tables.py
   ```

   Writes `report/tables/*.tex` (use `--out DIR` for another folder).

6. **Tests.** The fast tests use a tiny sample file. The slow ones (e2e) use the full dataset.

   ```bash
   uv run --locked pytest -m "not e2e"
   uv run --locked pytest -m e2e
   ```

   You should see all tests pass. The e2e run takes noticeably longer.

### Rebuild the report and slides (optional)

The report needs LaTeX (`latexmk`, LuaLaTeX, Biber). The deliverable is `report/G8.Report2.pdf`. The build writes `thesis.pdf`, which is then copied to that name:

```bash
cd report
latexmk -r latexmkrc_2 -jobname=thesis thesis.tex
cp thesis.pdf G8.Report2.pdf
```

The slides need Node.js and the `pptxgenjs` package (`npm install pptxgenjs`). The colour theme is optional: set `PPTX_THEME_JS` to the path of an `apply_theme.js` file (default: `apply_theme.js` next to `build_deck.js`). Without it the build prints a warning and produces unstyled slides.

```bash
cd report/presentation
node build_deck.js
```

## Results

All numbers come from the files in `outputs/`.

### Task 3: cleaning (`outputs/task3/cleaning_report.json`)

| Step | Rows left | Columns left |
|---|---:|---:|
| Raw file | 225,745 | 79 |
| Drop duplicate header column (`Fwd Header Length.1`) | 225,745 | 78 |
| Drop rows with infinite or missing values (34 rows) | 225,711 | 78 |
| Drop duplicate rows (2,629 rows) | 223,082 | 78 |
| Drop constant columns (10) | 223,082 | 68 |
| Drop columns identical to another (8) | 223,082 | 60 |

The last column is the label, so 59 columns are features. Class counts (`label_summary_raw.csv`, `label_summary_clean.csv`):

| Label | Before cleaning | After cleaning |
|---|---:|---:|
| BENIGN | 97,718 | 95,068 |
| DDoS | 128,027 | 128,014 |

Read it like this: cleaning removes about 1 % of the rows and barely touches the attack rows. Training uses 156,157 flows and testing 66,925 (`outputs/task4/run_log.txt`).

### Task 4: four models (`outputs/task4/comparison.csv`)

| Model | Accuracy | DDoS F1 | DDoS precision | DDoS recall |
|---|---:|---:|---:|---:|
| Logistic Regression, default | 0.9693 | 0.9739 | 0.9503 | 0.9988 |
| Logistic Regression, balanced | 0.9698 | 0.9744 | 0.9511 | 0.9988 |
| Decision Tree, default | 0.9995 | 0.9996 | 0.9998 | 0.9993 |
| Decision Tree, balanced | 0.9995 | 0.9996 | 0.9998 | 0.9993 |

("Balanced" means the model was told to treat both classes as equally important.) Read it like this: both model families catch nearly every attack, but the Decision Tree almost never raises a false alarm.

Mistakes on the 66,925 test flows (`outputs/task4/metrics.json`, 28,521 normal and 38,404 attack flows):

| Model | Normal flows wrongly flagged | Attacks missed |
|---|---:|---:|
| Logistic Regression, default | 2,008 | 45 |
| Logistic Regression, balanced | 1,974 | 45 |
| Decision Tree (both) | 7 | 25 |

Because of this, the default Decision Tree is used for the real-time step.

### Real-time detection (`outputs/realtime/run_log.txt`)

| Item | Value |
|---|---:|
| Model | binary_dt_default |
| Flows read | 569 |
| Dropped (protocol 0, e.g. non-TCP/UDP traffic) | 22 |
| Flows classified | 547 |
| Flagged as DDoS | 0 |
| Time per flow | mean 13.537 ms, median 12.840 ms |

Read it like this: our own recording contained only ordinary traffic, and the model raised no false alarms on it. It does not test whether the model would catch a real attack on our network, because there was none in the recording.

### Caveat: Destination Port is a shortcut

> [!WARNING]
> The very high scores may partly come from a shortcut. `Destination Port` (the service a flow talks to) ranks 2nd of the 59 features in the selection score (`outputs/task3/feature_scores_binary.csv`) and is one of the 20 features every model uses. In this dataset the attack flows are very uniform, so the port alone gives away a lot. A model that leans on it may do much worse on attacks that use other ports. We did not run an experiment without this feature, so we cannot say how much it matters.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `ERROR: ... is missing or a git-lfs pointer` | Run `git lfs pull`. If `git lfs` is unknown, install Git LFS first (Ubuntu: `sudo apt install git-lfs`, then `git lfs install`). |
| `uv: command not found` | Install uv from the link above and open a new terminal. |
| Commands fail with "No such file" | Check that you are in the `Lab2/` folder (`pwd`). |
| Tests skip with "real output files missing" | Run steps 2 to 4 first, or use `bash run.sh`. |
| Real-time step cannot find models | Run step 3 first; it creates `artifacts/models/`. |
| LaTeX build fails | Install LaTeX tools, see the Lab 1 README for example packages. |
| `node build_deck.js` fails with "Cannot find module" | Run `npm install pptxgenjs`. |

## Read more

- Report: [report/G8.Report2.pdf](report/G8.Report2.pdf)
- Slides: [report/presentation/G8.Lab2.Presentation.pptx](report/presentation/G8.Lab2.Presentation.pptx)
- Task description: [lab-2.pptx](lab-2.pptx)
