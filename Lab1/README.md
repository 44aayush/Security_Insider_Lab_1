# Lab 1: Networking Basics, Monitoring, Attacks and Machine Learning

Lab 1 is a research and measurement lab: we studied how the internet works, recorded real network traffic, looked at how it gets attacked, and asked whether machine learning can spot those attacks.

## In plain words

- **The problem:** Before you can defend a network, you need to know how it normally works and how it gets attacked.
- **What we did:** We read up on the basics, recorded our own traffic with a free tool (Wireshark), described five common attacks, and reviewed how machine learning can detect them.
- **What came out:** A written report and a slide deck. There is **no program to run** in this lab.
- **Good to know:** We did not run any attack tool. Attacks are described from the literature only.

### Words used here

| Word | Meaning |
|---|---|
| Packet | A small chunk of data sent over a network. |
| Wireshark | A free program that records packets and lets you inspect them. |
| TCP/IP stack | The set of layers (from cable to web page) that make the internet work. |
| DDoS | Many machines flood one target so real users cannot get through. |
| BGP | The system that tells networks on the internet how to reach each other. |
| XDP / eBPF | A way to filter packets very early inside the Linux kernel, used for defense. |
| Machine learning | Software that learns patterns from examples instead of following fixed rules. |

## What's in this folder

| Path | What it is (plain words) |
|---|---|
| [lab-1.pdf](lab-1.pdf) | The task description we were given (the spec). |
| [G8_Report1_source/thesis.pdf](G8_Report1_source/thesis.pdf) | Our finished report. Start here. |
| [Lab1_Security_Insider_Group8_edited.pptx](Lab1_Security_Insider_Group8_edited.pptx) | Our presentation slides. |
| [G8_Report1_source/](G8_Report1_source/) | The source files the report is built from (text, images, references). |
| [G8_Report1_source/chapters/](G8_Report1_source/chapters/) | One file per chapter of the report. |
| [G8_Report1_source/images/](G8_Report1_source/images/) | Wireshark screenshots and diagrams used in the report. |

## Before you start

You only need this to read the results. Building the PDF yourself is optional (see below).

- [ ] **A PDF viewer.** Any browser or document viewer works. Nothing to check.
- [ ] **A program that opens .pptx files** for the slides (PowerPoint, LibreOffice Impress, Google Slides). Nothing to check.
- [ ] **A terminal (only for rebuilding the PDF).** On Ubuntu press Ctrl+Alt+T. Run the commands from the lab folder, `Lab1/`.

## Run it

There is nothing to run. To see the results:

1. Open the report: [G8_Report1_source/thesis.pdf](G8_Report1_source/thesis.pdf). You should see the full report, one chapter per topic.
2. Open the slides: [Lab1_Security_Insider_Group8_edited.pptx](Lab1_Security_Insider_Group8_edited.pptx).
3. Open the task description: [lab-1.pdf](lab-1.pdf), if you want to compare our work with what was asked.

### Optional: Rebuild the PDF

The report is written in LaTeX. You only need this if you changed a chapter. It uses LuaLaTeX and Biber (for the reference list).

On Ubuntu or Debian you can, for example, install the tools with:

```bash
sudo apt install latexmk texlive-luatex texlive-latex-extra texlive-bibtex-extra biber
```

Then build. This compiles the chapters into `thesis.pdf` and removes temporary files afterwards:

```bash
cd G8_Report1_source
latexmk -r latexmkrc_2 thesis.tex
```

You should see `thesis.pdf` updated in `G8_Report1_source/`. It may take a minute or two.

> [!NOTE]
> The report may need extra LaTeX packages depending on your system. If the build stops with "File ... not found", install the package named in the message.

## The four topics

1. **Networking basics.** How data travels: the TCP/IP layers, the main protocols, and how the internet is stitched together (BGP, internet providers, exchange points such as DE-CIX).
2. **Monitoring tools.** We recorded our own traffic with Wireshark and looked at five things: a ping (ICMP), a name lookup (DNS), the TCP three-way handshake, how a web request is wrapped in layers (HTTP), and an encrypted connection (HTTPS/TLS).
3. **Network attacks and defense.** Five attack types, with DDoS in more depth (including reflection and amplification), the defenses networks use, attack tools (described only, never run) and defense tools such as Cloudflare and eBPF/XDP.
4. **Machine learning.** Why a learned model can spot attack traffic better than a fixed rule, which algorithms are used for DDoS detection, how they are evaluated, and what makes it hard.

## Results

Lab 1 has no numbers to reproduce. The results are the findings in the report: what the Wireshark captures showed (chapter "Results") and how they connect to the attacks (chapter "Discussion").

## Troubleshooting

| Symptom | Fix |
|---|---|
| `latexmk: command not found` | Install the tools (see "Rebuild the PDF"). |
| The build fails on a missing file or package | Install the LaTeX package named in the error message. |
| The slides look different from the report | The slides are a short summary. The report has the full detail. |

## Read more

- Report: [G8_Report1_source/G8.Report1.pdf](G8_Report1_source/G8.Report1.pdf)
- Slides: [Lab1_Security_Insider_Group8_edited.pptx](Lab1_Security_Insider_Group8_edited.pptx)
- Task description: [lab-1.pdf](lab-1.pdf)
