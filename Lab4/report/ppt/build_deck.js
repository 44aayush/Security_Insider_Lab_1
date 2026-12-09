// Builds the Lab 4 presentation (G8) from the numbers and figures of G8.Report4.pdf
// and writes the matching speaking script Presentation.md from the same slide data.
// Needs pptxgenjs: run "npm install pptxgenjs" in report/ppt, or point NODE_PATH at an existing node_modules.
// Run: cd report/ppt && node build_deck.js   (or: NODE_PATH=/path/to/node_modules node build_deck.js)
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const THEME_JS = process.env.PPTX_THEME_JS || path.join(__dirname, "apply_theme.js");
let applyTheme;
try {
  ({ applyTheme } = require(THEME_JS));
} catch (err) {
  if (err.code !== "MODULE_NOT_FOUND") throw err;
  console.warn("theme not found (set PPTX_THEME_JS); building unstyled");
  applyTheme = async () => {};
}

const REPORT = path.resolve(__dirname, "..");
const LAB4 = path.resolve(REPORT, "..");
const SS = (n) => path.join(LAB4, "SS", n + ".png");
const OUT = path.join(__dirname, "G8.Lab4.Presentation.pptx");
const MD = path.join(__dirname, "Presentation.md");

const A = "Aayush Kapoor", J = "Justlyn Kaniyanthara Johnson";

const THEME = {
  name: "G8 Lab4 Passau",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1B2433", lt1: "FFFFFF", dk2: "1F3A5F", lt2: "EEF2F7",
    accent1: "F39200", accent2: "1F3A5F", accent3: "4F7CAC",
    accent4: "6B7280", accent5: "C0392B", accent6: "2E8B57",
    hlink: "4F7CAC", folHlink: "6B7280",
  },
};

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.author = `${J}, ${A}`;
pres.title = "Lab 4: DDoS Defense with eBPF/XDP";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const SW = 13.333, SH = 7.5;
const FOOT = "Group 8 · Security Insider Lab I · Lab 4";


// ---------- layouts ----------
const LOGO_TITLE = { path: path.join(REPORT, "images/uni-logo.png"), x: SW - 0.45 - 2.1, y: 0.3, w: 2.1, h: 2.1 * 133 / 500 };
const LOGO_SMALL = { path: path.join(REPORT, "images/uni-logo.png"), x: SW - 0.5 - 1.7, y: 0.4, w: 1.7, h: 1.7 * 133 / 500 };
pres.defineSlideMaster({
  title: "TITLE",
  background: { color: C.background1 },
  objects: [
    { rect: { x: 0, y: 0, w: 8.2, h: SH, fill: { color: C.text2 } } },
    { image: LOGO_TITLE },
    { placeholder: { options: { name: "title", type: "title", x: 0.7, y: 1.0, w: 7.0, h: 3.0,
        fontSize: 40, bold: true, color: C.background1, align: "left", valign: "bottom", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.7, y: 4.35, w: 7.0, h: 2.4,
        fontSize: 18, color: C.background2, valign: "top", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background1 },
  margin: [0.5, 0.5, 0.7, 0.5],
  objects: [
    { image: LOGO_SMALL },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.3, w: 10.3, h: 0.8,
        fontSize: 34, bold: true, color: C.text2, align: "left", valign: "middle", margin: 0 }, text: "" } },
    { text: { text: FOOT, options: { x: 0.6, y: 7.05, w: 6, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 } } },
  ],
  slideNumber: { x: 12.2, y: 7.05, w: 0.7, h: 0.3, fontSize: 10, color: C.accent4, align: "right" },
});
pres.defineSlideMaster({
  title: "CLOSING",
  background: { color: C.background1 },
  objects: [
    { rect: { x: 0, y: 0, w: 5.0, h: SH, fill: { color: C.text2 } } },
    { image: LOGO_TITLE },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.6, w: 3.9, h: 1.6,
        fontSize: 36, bold: true, color: C.background1, align: "left", valign: "top", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.2, y: 7.05, w: 0.7, h: 0.3, fontSize: 10, color: C.accent4, align: "right" },
});

// ---------- helpers ----------
const shadow = () => ({ type: "outer", color: "000000", opacity: 0.15, blur: 6, offset: 2, angle: 90 });
const SLIDES = []; // data for Presentation.md
const SECS = new Set();
function ensureSection(name) { if (!SECS.has(name)) { pres.addSection({ title: name }); SECS.add(name); } }
const BOTH = A + ", " + J;

function content(section, title, meta) {
  ensureSection(section);
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  SLIDES.push({ title, ...meta });
  s.addNotes("Speaker: " + meta.speaker + " (about " + meta.time + ").\n\n" + meta.notes);
  s.addText(meta.speaker, { x: 6.8, y: 7.05, w: 5.2, h: 0.3, fontSize: 10, color: C.accent4, align: "right", margin: 0, isTextBox: true, objectName: "speaker" });
  return s;
}

// Places a (cropped) screenshot inside the box x,y,w,h, centred, as large as fits.
// crop = [x0, y0, x1, y1] as fractions of the picture. Logs the printed size in pt per source pixel.
function shot(s, file, pw, ph, crop, x, y, w, h, name) {
  const [fx0, fy0, fx1, fy1] = crop;
  const vw = (fx1 - fx0) * pw, vh = (fy1 - fy0) * ph;
  const r = Math.min(w / vw, h / vh);
  const W = vw * r, H = vh * r;
  const ix = x + (w - W) / 2, iy = y + (h - H) / 2;
  s.addShape(pres.shapes.RECTANGLE, { x: ix - 0.04, y: iy - 0.04, w: W + 0.08, h: H + 0.08,
    fill: { color: C.background1 }, line: { color: C.background2, width: 1 }, shadow: shadow(), objectName: name + " frame" });
  const o = { path: SS(file), x: ix, y: iy, w: W, h: H, altText: name, objectName: name };
  if (fx0 > 0 || fy0 > 0 || fx1 < 1 || fy1 < 1) {
    const Wf = W / (fx1 - fx0), Hf = H / (fy1 - fy0); // size of the whole picture at this scale
    o.w = Wf; o.h = Hf;
    o.sizing = { type: "crop", x: fx0 * Wf, y: fy0 * Hf, w: W, h: H };
  }
  s.addImage(o);
  SHOTS.push(file + " " + name + ": " + (r * 72).toFixed(2) + " pt per source pixel");
  return { x: ix, y: iy, w: W, h: H };
}
const SHOTS = [];
function caption(s, text, x, y, w, align = "left") {
  s.addText(text, { x, y, w, h: 0.3, fontSize: 12, italic: true, color: C.accent4, margin: 0, align, isTextBox: true });
}
function stat(s, x, y, w, h, value, label, color = C.text2, fill = C.background2, vsize = 28) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: fill }, objectName: "stat " + label });
  s.addText(value, { x: x + 0.2, y: y + 0.08, w: w - 0.4, h: 0.62, fontSize: vsize, bold: true, color, fontFace: THEME.headFontFace, margin: 0, valign: "bottom", isTextBox: true });
  s.addText(label, { x: x + 0.2, y: y + 0.76, w: w - 0.4, h: h - 0.86, fontSize: 14, color: C.text1, margin: 0, valign: "top", isTextBox: true });
}
function badge(s, x, y, d, n, color = C.accent1) {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color }, line: { color }, objectName: "badge " + n });
  s.addText(String(n), { x, y, w: d, h: d, fontSize: 16, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true });
}
const hcell = (t, al = "left") => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.text2 }, align: al, fontSize: 14 } });
const cell = (t, al = "left", o = {}) => ({ text: t, options: { align: al, fontSize: 14, color: C.text1, ...o } });
function table(s, rows, x, y, w, colW, rowH) {
  s.addTable(rows, { x, y, w, colW, rowH, border: { type: "solid", pt: 0.5, color: "C9D1DC" }, fontFace: THEME.bodyFontFace, valign: "middle", margin: [0.03, 0.1, 0.03, 0.1], objectName: "table" });
}
function bul(s, items, x, y, w, h, size = 14, gap = 6) {
  s.addText(items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } })),
    { x, y, w, h, fontSize: size, color: C.text1, valign: "top", paraSpaceAfter: gap, margin: 0, isTextBox: true });
}
function box(s, x, y, w, h, head, sub, fill = C.background2, hc = C.text2, top = false) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: fill }, objectName: "box " + head });
  if (top) {
    s.addText(head, { x: x + 0.2, y: y + 0.1, w: w - 0.4, h: 0.5, fontSize: 20, bold: true, color: hc, fontFace: THEME.headFontFace, margin: 0, valign: "top", isTextBox: true });
    s.addText(sub, { x: x + 0.2, y: y + 0.65, w: w - 0.4, h: h - 0.75, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
    return;
  }
  s.addText(head, { x: x + 0.15, y: y + 0.08, w: w - 0.3, h: sub ? h * 0.5 : h - 0.16, fontSize: 16, bold: true, color: hc, fontFace: THEME.headFontFace, margin: 0, valign: sub ? "bottom" : "middle", isTextBox: true });
  if (sub) s.addText(sub, { x: x + 0.15, y: y + 0.08 + h * 0.5, w: w - 0.3, h: h * 0.5 - 0.16, fontSize: 14, color: C.text1, margin: 0, valign: "top", isTextBox: true });
}
function arrow(s, x, y, w, h, name, dir = "RIGHT_ARROW") {
  s.addShape(pres.shapes[dir], { x, y, w, h, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: name });
}
function note(s, x, y, w, h, text, size = 16) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: WARM }, line: { color: WARM }, objectName: "note card" });
  s.addText(text, { x: x + 0.25, y: y + 0.05, w: w - 0.5, h: h - 0.1, fontSize: size, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
}
const WARM = "FDEBCF";
// shared chart style: same fonts, colours and sizes on every chart
function chartStyle(title, extra) {
  return Object.assign({
    showTitle: true, title, titleFontSize: 14, titleColor: "1B2433", titleFontFace: "+mn-lt",
    showValue: true, dataLabelFontSize: 12, dataLabelFontFace: "+mn-lt", dataLabelColor: "1B2433",
    catAxisLabelFontSize: 12, catAxisLabelFontFace: "+mn-lt", catAxisLabelColor: "1B2433",
    valAxisLabelFontSize: 12, valAxisLabelFontFace: "+mn-lt", valAxisLabelColor: "6B7280",
    valGridLine: { color: "D9DEE5", size: 0.5 }, catGridLine: { style: "none" },
    legendFontSize: 12, legendFontFace: "+mn-lt", legendColor: "1B2433",
  }, extra);
}

// ============ 1. Title ============
{
  const meta = { speaker: A, time: "0:30",
    notes: "Welcome. This is Lab 4 of the Security Insider Lab, group 8. In Lab 3 we detected DDoS flows in a Python process. In Lab 4 we moved the whole defense into the Linux kernel: one XDP program captures packets, computes flow features, classifies each flow and drops the traffic of a malicious source. I start with the design, Justlyn covers Task 1 and the training, I come back for the kernel checks and the live results, and Justlyn finishes with the real capture, the web interface and Docker. The three numbers on the right are the result: one XDP program, an F1 score of 0.9995 for both models on 22,818 test flows, and no benign flow dropped when we replayed dataset flows through the running program." };
  ensureSection("Introduction");
  const s = pres.addSlide({ masterName: "TITLE", sectionTitle: "Introduction" });
  const title = "Lab 4: DDoS Defense with eBPF/XDP";
  s.addText(title, { placeholder: "title" });
  s.addText([
    { text: "In-kernel detection and filtering", options: { breakLine: true, bold: true } },
    { text: "Security Insider Lab I · Group 8", options: { breakLine: true } },
    { text: A + ", " + J, options: { breakLine: true } },
    { text: "Presentation, 16 December 2026" },
  ], { placeholder: "body", paraSpaceAfter: 6 });
  s.addNotes("Speaker: " + meta.speaker + " (about " + meta.time + ").\n\n" + meta.notes);
  SLIDES.push({ title, ...meta, summary: ["Headline numbers: one XDP program; F1 0.9995 for DT and XGBoost on 22,818 test flows; in four replay captures every replayed DDoS flow was dropped and no benign flow."] });
  stat(s, 8.9, 2.5, 3.9, 1.5, "1 XDP program", "capture, flowmeter, DT + XGBoost, filter", C.text2);
  stat(s, 8.9, 4.15, 3.9, 1.5, "F1 0.9995", "DT and XGBoost on 22,818 test flows", C.accent6);
  stat(s, 8.9, 5.8, 3.9, 1.5, "0 benign drops", "every replayed DDoS flow blocked", C.accent1);
}

// ============ 2. Best case ============
{
  const s = content("Introduction", "Best case: classifier in the kernel", { speaker: A, time: "0:45",
    summary: ["Three cases on the task sheet; we build the best case.", "Order of the talk: Task 1 (J), architecture and features (A), data and training (J), kernel checks, live cycle, replay and proof (A), live capture, Task 3 and Task 4 (J)."],
    notes: "The task sheet lists three cases. In the acceptable case the classifier runs in user space and the filter in the kernel. In the best case the classifier and the filter both run in the kernel. In the also acceptable case any classifier can be combined with any filtering. We built the best case, so user space only trains and exports the models, loads them and shows results. The row below is also our agenda: Justlyn starts with Task 1, I explain the architecture and the features, Justlyn presents the data and the training, I show the kernel checks, the live cycle, the replay and the proof, and Justlyn closes with the live capture, the web interface and Docker. The task sheet forbids attack tools, so we show the filter without one." });
  box(s, 0.6, 1.4, 3.9, 2.0, "Acceptable", "Classifier at user level, XDP filter at kernel level", C.background2, C.text2, true);
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 4.72, y: 1.4, w: 3.9, h: 2.0, rectRadius: 0.08, fill: { color: WARM }, line: { color: C.accent1, width: 2 }, shadow: shadow(), objectName: "best case card" });
  s.addText("Best case (ours)", { x: 4.92, y: 1.5, w: 3.5, h: 0.5, valign: "top", fontSize: 20, bold: true, color: C.accent1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  s.addText("Classifier at kernel level and XDP filter at kernel level, in one XDP program", { x: 4.92, y: 2.05, w: 3.5, h: 1.25, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
  box(s, 8.84, 1.4, 3.9, 2.0, "Also acceptable", "Any classifier with any filtering", C.background2, C.text2, true);
  s.addText("Our parts, in order", { x: 0.6, y: 3.85, w: 12.1, h: 0.45, fontSize: 20, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  const tasks = [["Task 1", "xdp-tools in a sandbox", "Justlyn"], ["Task 2", "Architecture, features", "Aayush"], ["Task 2", "Data, training", "Justlyn"], ["Task 2", "Kernel checks, live cycle, replay, proof", "Aayush"], ["Tasks 2, 3, 4", "Live capture, web interface, Docker", "Justlyn"]];
  tasks.forEach((t, i) => {
    const x = 0.6 + i * 2.45;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 4.45, w: 2.3, h: 2.1, rectRadius: 0.08, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: "task chip " + i });
    s.addText(t[0], { x: x + 0.15, y: 4.55, w: 2.0, h: 0.4, fontSize: 18, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
    s.addText(t[1], { x: x + 0.15, y: 5.0, w: 2.0, h: 0.95, fontSize: 14, color: C.text1, margin: 0, valign: "top", isTextBox: true });
    s.addText(t[2], { x: x + 0.15, y: 6.1, w: 2.0, h: 0.3, fontSize: 14, italic: true, color: C.accent1, margin: 0, isTextBox: true });
  });
}

// ============ 3. Task 1 sandbox and rules ============
{
  const s = content("Task 1", "Task 1: xdp-filter in a sandbox", { speaker: J, time: "1:15",
    summary: ["xdp-tools v1.6.3-32-g92a9828 built and installed.", "Sandbox: netns lab4t1, veth t1-host 10.10.0.1/24 and t1-ns 10.10.0.2/24, generic (skb) mode, trap cleanup.", "IP rule on source 10.10.0.2: the ping loses all packets, status shows XDP_DROP. Port rule 8000: HTTP 200, timeout, 200 after removal."],
    notes: "Task 1 is the configuration of xdp-tools. We built version v1.6.3-32-g92a9828 from source and installed it once, without a second copy from the distribution. A wrong xdp-filter rule on the main uplink can lock a remote user out, so every command runs in a sandbox that our script task1_demo.sh creates: a network namespace called lab4t1 with a veth pair. The host end t1-host at 10.10.0.1 carries the XDP program in generic mode, and the namespace end t1-ns at 10.10.0.2 is the other side. A trap removes everything when the script ends, also after an error. The screenshot shows the source-IP rule: the ping from the namespace loses all three packets, and the status output counts the drops and lists the address with its hits. For the port rule, a small web server in the namespace answers HTTP 200, times out while the rule on port 8000 exists, and answers 200 again after we remove it." });
  box(s, 0.6, 1.4, 2.3, 1.5, "host", "t1-host 10.10.0.1/24");
  s.addShape(pres.shapes.LEFT_RIGHT_ARROW, { x: 3.0, y: 1.95, w: 0.7, h: 0.4, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: "veth arrow" });
  box(s, 3.8, 1.4, 2.3, 1.5, "netns lab4t1", "t1-ns 10.10.0.2/24");
  bul(s, ["xdp-tools v1.6.3-32-g92a9828, built and installed once", "xdp-filter runs on t1-host in generic (skb) mode; the main uplink is never touched", "A trap removes the program, the server and the namespace at the end"], 0.6, 3.3, 5.5, 2.6, 16, 10);
  shot(s, "SS_T1_4", 746, 674, [0, 0.04, 1, 0.475], 6.6, 1.4, 6.1, 2.9, "xdp-filter IP rule and status");
  caption(s, "IP rule on source 10.10.0.2: the ping loses 3 of 3 packets, XDP_DROP counts 3", 6.6, 4.4, 6.1);
  stat(s, 6.6, 5.0, 2.95, 1.7, "IP rule", "ping 100 % lost; removed with -r, the ping works again", C.accent5, C.background2, 24);
  stat(s, 9.75, 5.0, 2.95, 1.7, "Port rule", "port 8000: HTTP 200, timeout, 200 after removal", C.text2, C.background2, 24);
}

// ============ 4. Task 1 xdpdump and poll ============
{
  const s = content("Task 1", "Task 1: xdpdump shows XDP_DROP", { speaker: J, time: "1:15",
    summary: ["xdpdump --rx-capture=entry,exit records every packet at entry and at exit with the action; exit shows XDP_DROP while the rule is active.", "xdp-filter poll -i 1000: 16 XDP_DROP packets per period, XDP_PASS slowly growing; then unload.", "xdp-filter is static: no flows, no classifier. Task 2 builds what is missing."],
    notes: "xdpdump attaches itself to the program that already runs on the interface. With the option rx-capture entry,exit it records every packet twice: when it enters the program and when it leaves, together with the action. While the IP rule is active, the exit lines of the ping packets of size 98 and 42 bytes show DROP, and the other traffic shows PASS. The option -x prints a hex dump, and writing the pcap to standard output and piping it into tcpdump decodes the same packets as ICMP echo requests. xdp-filter poll prints the rate per action once a second. It shows 16 packets counted as XDP_DROP in every period and a slowly growing XDP_PASS count. At the end xdp-filter unload removes the program. So xdp-filter is a ready-made, static filter: an operator adds the rules, it has no notion of a flow and no classifier. Task 2 builds what is missing, a filter whose rules the kernel program writes itself from a per-flow classification." });
  shot(s, "SS_T1_5", 1121, 882, [0.185, 0.221, 0.885, 0.46], 0.6, 1.4, 7.1, 2.3, "xdpdump entry and exit with XDP_DROP");
  caption(s, "xdpdump --rx-capture=entry,exit: the exit records of the dropped packets", 0.6, 3.85, 7.1);
  shot(s, "SS_T1_9", 762, 678, [0, 0, 0.58, 0.19], 8.2, 1.4, 4.5, 1.4, "xdp-filter poll counters");
  caption(s, "xdp-filter poll -i 1000: 16 XDP_DROP per period", 8.2, 3.0, 4.5);
  box(s, 0.6, 4.5, 5.9, 2.3, "xdpdump", "Entry and exit record per packet with the action; -x prints a hex dump; -w - piped into tcpdump decodes the ICMP packets", C.background2, C.text2, true);
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 6.8, y: 4.5, w: 5.9, h: 2.3, rectRadius: 0.08, fill: { color: WARM }, line: { color: WARM }, objectName: "missing card" });
  s.addText("What is missing", { x: 7.0, y: 4.6, w: 5.5, h: 0.5, fontSize: 20, bold: true, color: C.accent1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  s.addText("xdp-filter is static: no flows and no classifier, the operator adds every rule. Task 2 builds a filter whose rules the kernel writes itself.", { x: 7.0, y: 5.15, w: 5.5, h: 1.55, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
}

// ============ 5. Architecture ============
{
  const s = content("Task 2", "One XDP program does the cycle", { speaker: A, time: "1:30",
    summary: ["client 172.28.1.20 to ext0: capture, blocklist, flowmeter, classify, filter; XDP_PASS to int0 and nginx 172.28.2.10 or apache 172.28.2.11.", "User space (agent.py, webui.py) uses bpftool; browser reaches mgmt0:8080.", "Internal errors fail open."],
    notes: "This is the data path of the best case. The client at 172.28.1.20 sends HTTP requests through an IDS container that works as an inline gateway. On the interface ext0, one XDP program runs five stages. One, it sees every frame before the IP stack. Two, it checks the blocklist and drops the packet if the source is blocked. Three, the flowmeter keeps per-flow counters in a kernel map. Four, at certain packets it classifies the flow with the trees stored in maps. Five, a malicious verdict puts the source on the blocklist and drops the packet. Packets that pass are forwarded through int0 to nginx at 172.28.2.10 and apache at 172.28.2.11. User space is only the agent and the web interface. They call bpftool to load the model and read the maps, and the browser on the host reaches the interface on mgmt0, port 8080. All internal errors fail open, so the packet passes." });
  box(s, 0.6, 3.35, 1.9, 1.2, "client", "172.28.1.20");
  arrow(s, 2.6, 3.7, 0.55, 0.5, "arrow client");
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 3.25, y: 1.3, w: 5.5, h: 4.6, rectRadius: 0.1, fill: { color: C.background2 }, line: { color: C.text2, width: 1.5 }, objectName: "xdp panel" });
  s.addText("xdp_ids on ext0", { x: 3.5, y: 1.38, w: 5.0, h: 0.45, fontSize: 20, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  const st = [["capture", "XDP hook, before the IP stack"], ["blocklist", "source blocked? drop"], ["flowmeter", "per-flow counters in a map"], ["classify", "DT / XGBoost trees in maps"], ["filter", "malicious: block source, drop"]];
  st.forEach((r, i) => {
    const y = 1.95 + i * 0.77;
    badge(s, 3.5, y + 0.07, 0.5, i + 1, i === 4 ? C.accent5 : C.text2);
    s.addText(r[0], { x: 4.15, y, w: 1.4, h: 0.64, fontSize: 16, bold: true, color: C.text2, margin: 0, valign: "middle", isTextBox: true });
    s.addText(r[1], { x: 5.55, y, w: 3.1, h: 0.64, fontSize: 14, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
  });
  arrow(s, 8.85, 3.0, 0.6, 0.5, "arrow pass");
  s.addText("XDP_PASS to int0", { x: 8.65, y: 3.55, w: 1.2, h: 0.8, fontSize: 14, bold: true, color: C.accent1, margin: 0, align: "center", isTextBox: true });
  box(s, 9.9, 1.9, 2.8, 1.2, "nginx", "172.28.2.10");
  box(s, 9.9, 3.35, 2.8, 1.2, "apache", "172.28.2.11");
  s.addText("Internal errors fail open: the packet passes.", { x: 9.9, y: 4.75, w: 2.8, h: 0.9, fontSize: 14, italic: true, color: C.accent4, margin: 0, valign: "top", isTextBox: true });
  note(s, 0.6, 6.05, 12.1, 0.8, "User space: agent.py and webui.py use bpftool to load the model and read the maps. Browser on the host: mgmt0:8080.");
}

// ============ 6. Features ============
{
  const s = content("Task 2", "Ten forward features, integer trees", { speaker: A, time: "1:30",
    summary: ["XDP sees ingress only: forward direction only.", "Ten features; Destination Port and Init_Win_bytes_forward excluded as shortcuts.", "Integer rule: x_int = floor(x * s); DT T = floor(t * s); XGB T = ceil(t * s) - 1; left iff x_int <= T.", "381 nodes, 24 bytes each."],
    notes: "XDP runs on ingress only, so the program sees the client-to-server direction of a flow and never the replies. The dataset also has backward and bidirectional features. Computing them differently in the kernel would silently change their meaning, so we use ten forward features that the kernel computes exactly with integer arithmetic. We left out two features on purpose: the destination port, because nearly all DDoS flows go to port 80, which is also the port of our demo servers, and Init_Win_bytes_forward, which is a fingerprint of the 2017 attack hosts. eBPF has no floating point, so we train on raw values and convert each threshold to an integer. The kernel feature is the floor of x times the scale. The Decision Tree threshold is the floor of t times the scale, and for XGBoost it is the ceiling minus one. In both cases the kernel rule is: go left if x is at most T. XGBoost leaves are stored as integers times 2 to the 16. The exported model has 381 nodes of 24 bytes each." });
  s.addText("XDP sees ingress only, so only the client-to-server direction is visible. Backward and bidirectional features are not used.", { x: 0.6, y: 1.3, w: 7.0, h: 0.8, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 2.2, w: 7.0, h: 2.45, rectRadius: 0.08, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: "features card" });
  s.addText("Ten forward-direction features", { x: 0.8, y: 2.3, w: 6.6, h: 0.4, fontSize: 18, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  bul(s, ["Total Fwd Packets", "Total Length of Fwd Packets", "Fwd Packet Length Max", "Fwd Packet Length Min", "Fwd Packet Length Mean"], 0.8, 2.8, 3.4, 1.8, 14, 2);
  bul(s, ["Fwd IAT Total", "Fwd IAT Mean", "Fwd IAT Max", "Fwd IAT Min", "act_data_pkt_fwd"], 4.3, 2.8, 3.2, 1.8, 14, 2);
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 4.85, w: 7.0, h: 1.95, rectRadius: 0.08, fill: { color: WARM }, line: { color: WARM }, objectName: "excluded card" });
  s.addText("Left out on purpose", { x: 0.8, y: 4.95, w: 6.6, h: 0.4, fontSize: 18, bold: true, color: C.accent1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  bul(s, ["Destination Port: a shortcut, the demo servers use port 80", "Init_Win_bytes_forward: a fingerprint of the 2017 attack hosts"], 0.8, 5.4, 6.6, 1.3, 14, 4);
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 8.0, y: 1.3, w: 4.7, h: 5.5, rectRadius: 0.1, fill: { color: C.text2 }, line: { color: C.text2 }, objectName: "integer rule card" });
  s.addText("The integer rule", { x: 8.25, y: 1.45, w: 4.2, h: 0.5, fontSize: 20, bold: true, color: C.background1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  const rule = ["x_int = floor(x · s)", "DT: T = floor(t · s)", "XGB: T = ceil(t · s) − 1", "kernel: left iff x_int ≤ T", "XGB leaf = round(leaf · 2^16)"];
  s.addText(rule.map((t, i) => ({ text: t, options: { breakLine: i < rule.length - 1 } })), { x: 8.25, y: 2.1, w: 4.2, h: 3.2, fontSize: 16, fontFace: "Courier New", color: C.background1, valign: "top", paraSpaceAfter: 26, margin: 0, isTextBox: true });
  s.addText("381 nodes in total, 24 bytes each", { x: 8.25, y: 5.8, w: 4.2, h: 0.8, fontSize: 16, bold: true, color: C.accent1, margin: 0, valign: "bottom", isTextBox: true });
}

// ============ 7. Data ============
{
  const s = content("Task 2", "Data: 152,118 unique rows", { speaker: J, time: "0:45",
    summary: ["CIC-IDS2017 Friday DDoS file with the Lab 3 cleaning: 225,745 raw flows, 223,082 after removing 34 infinite or missing rows and 2,629 duplicates.", "Projection onto the ten features: 70,964 repeated rows removed (54,034 benign, 16,930 DDoS), so no identical row sits in two splits; 18 vectors with both labels kept.", "152,118 rows split 70/15/15 stratified: 106,482 / 22,818 / 22,818; test has 16,663 DDoS and 6,155 benign. Different from the Lab 3 split."],
    notes: "We use the Friday-afternoon DDoS file of CIC-IDS2017 with the cleaning of Lab 3. The 225,745 raw flows become 223,082 after we remove 34 rows with infinite or missing values and 2,629 duplicates. Then we project the flows onto the ten kernel features and remove 70,964 rows that repeat on the ten features and the label, 54,034 benign and 16,930 DDoS. This matters: without it, identical rows could sit in the training and in the test split and the score would look better than it is. 18 feature vectors occur with both labels, and we keep them. The remaining 152,118 rows are split 70, 15 and 15 percent, stratified, into 106,482 training, 22,818 validation and 22,818 test flows. The test split has 16,663 DDoS and 6,155 benign flows. This split differs from Lab 3, so scores of the two labs are not directly comparable." });
  s.addChart(pres.charts.BAR, [
    { name: "Rows", labels: ["Raw", "Cleaned", "Unique", "Train", "Validation", "Test"], values: [225745, 223082, 152118, 106482, 22818, 22818] },
  ], Object.assign(chartStyle("Rows after each step", { dataLabelPosition: "outEnd", dataLabelFormatCode: "#,##0", valAxisLabelFormatCode: "#,##0", showLegend: false }),
    { x: 0.6, y: 1.35, w: 7.6, h: 5.45, barDir: "bar", catAxisOrientation: "maxMin", valAxisMinVal: 0, valAxisMaxVal: 300000, valAxisMajorUnit: 50000, chartColors: ["1F3A5F", "1F3A5F", "1F3A5F", "F39200", "F39200", "F39200"], barGapWidthPct: 45 }));
  stat(s, 8.6, 1.35, 4.1, 1.5, "70,964 rows", "repeat on the ten features and the label and are removed", C.accent1);
  stat(s, 8.6, 3.0, 4.1, 1.5, "16,663 : 6,155", "DDoS : benign in the test split", C.text2);
  stat(s, 8.6, 4.65, 4.1, 1.5, "18 vectors", "occur with both labels and are kept", C.accent4);
  s.addText("Differs from the Lab 3 split.", { x: 8.6, y: 6.4, w: 4.1, h: 0.4, fontSize: 14, italic: true, color: C.accent4, margin: 0, isTextBox: true });
}

// ============ 8. Training ============
{
  const s = content("Task 2", "Both models reach F1 0.9995", { speaker: J, time: "1:30",
    summary: ["DT depth 6, XGBoost 20 trees depth 4, chosen on validation (smallest depth within 0.0005 of the best F1); test split used once.", "Test: DT 2 FP / 14 FN, XGB 3 FP / 13 FN, F1 0.9995 both; integer models have the same confusion matrices as the float models.", "Fwd Packet Length Max and Total Length of Fwd Packets dominate: essentially a payload-size rule.", "Lab 3 reports XGBoost F1 1.0000 with 59 features on another split: not directly comparable."],
    notes: "We train a Decision Tree and an XGBoost model with 20 trees, a learning rate of 0.1 and no early stopping, so exactly 20 trees go to the kernel. The depth is chosen on the validation split: the smallest depth whose validation F1 is within 0.0005 of the best. That gives depth 6 for the Decision Tree and depth 4 for XGBoost. The test split is used once. On the 22,818 test flows both models reach an F1 of 0.9995. The Decision Tree makes 2 false alarms and misses 14 attacks, XGBoost makes 3 false alarms and misses 13. The integer models, which are the models as the kernel evaluates them, have the same confusion matrices as the floating-point models. Two payload-size features, the largest forward payload and the total forward payload, dominate both models, and the other eight features contribute little. That is why ten features are enough, and it is also the main limit of the model: it is essentially a payload-size rule. Lab 3 reports an F1 of 1.0000 for XGBoost with 59 features, but on another test split, so the numbers are not directly comparable." });
  const H = ["Model", "Acc", "Prec", "Rec", "F1", "TP", "TN", "FP", "FN"];
  const D = [["Decision Tree (d6, integer)", "0.9993", "0.9999", "0.9992", "0.9995", "16649", "6153", "2", "14"],
             ["XGBoost (20 trees, d4, integer)", "0.9993", "0.9998", "0.9992", "0.9995", "16650", "6152", "3", "13"]];
  const rows = [H.map((h, i) => hcell(h, i ? "right" : "left"))].concat(D.map((r) => r.map((v, i) => cell(v, i ? "right" : "left"))));
  table(s, rows, 0.6, 1.35, 12.13, [4.13, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0], 0.5);
  s.addText("Test metrics on 22,818 flows; DDoS is the positive class. The integer rows are the models as the kernel evaluates them.", { x: 0.6, y: 2.95, w: 12.13, h: 0.35, fontSize: 14, italic: true, color: C.accent4, margin: 0, isTextBox: true });
  s.addChart(pres.charts.BAR, [
    { name: "Decision Tree", labels: ["False alarms (FP)", "Missed attacks (FN)"], values: [2, 14] },
    { name: "XGBoost", labels: ["False alarms (FP)", "Missed attacks (FN)"], values: [3, 13] },
  ], Object.assign(chartStyle("Errors on 22,818 test flows", { dataLabelPosition: "outEnd", showLegend: true, legendPos: "b" }),
    { x: 8.3, y: 3.5, w: 4.43, h: 3.35, barDir: "col", barGrouping: "clustered", chartColors: ["1F3A5F", "F39200"], barGapWidthPct: 60 }));
  stat(s, 0.6, 3.5, 2.35, 2.3, "d6 and d4", "depths chosen on validation, within 0.0005 of the best F1", C.text2, C.background2, 22);
  stat(s, 3.1, 3.5, 2.35, 2.3, "2 features", "carry the decision: Fwd Packet Length Max and Total Length of Fwd Packets", C.accent1, C.background2, 22);
  stat(s, 5.6, 3.5, 2.35, 2.3, "= float", "integer models give the same confusion matrices as the float models", C.accent6, C.background2, 22);
  note(s, 0.6, 6.0, 7.35, 0.85, "Lab 3 used 59 features and another split, so its scores are not directly comparable.", 14);
}

// ============ 9. Verification and cost ============
{
  const s = content("Task 2", "Kernel equals model, at low cost", { speaker: A, time: "1:30",
    summary: ["Python integer evaluator = float model on 22,818 test rows, 100 %, max margin error 4.0e-5.", "Kernel classify_test = Python on 1,024 vectors, exact; 33 kernel tests pass.", "xdp_ids: 5,632 B translated, 3,241 B JIT. Timing: 9 ns untracked; mid-flow 67 / 57 / 56 ns; classifying 94 / 251 / 313 ns (DT / XGB / ALL)."],
    notes: "We check three links. First, the Python integer evaluator agrees with the floating-point model on all 22,818 test rows, 100 percent, and the largest XGBoost margin error is 4 times 10 to the minus 5. Second, a second program in the same object, classify_test, evaluates 1,024 test vectors in the kernel, and the results equal the Python evaluator exactly. Third, 33 kernel tests run the real program on crafted packets: flowmeter counts, the classification trigger, the blocklist and its expiry, the modes, and the pass-through of ARP, IPv6, ICMP, fragments and VLAN frames. All 33 pass, as the screenshot shows. Together this means the kernel decides what the trained model decides. The verifier accepts the program with 5,632 bytes translated and 3,241 bytes JIT-compiled. The chart shows the average time per packet. A packet that is not tracked costs 9 nanoseconds, a packet in the middle of a flow 56 to 67. A packet that triggers the classification costs 94 nanoseconds with the Decision Tree, 251 with XGBoost and 313 with ALL. Classification happens once per flow, so this cost is small." });
  const steps = [["Python integer = float model", "22,818 test rows, 100 % agree, max error 4.0 · 10⁻⁵"], ["Kernel classify_test = Python", "1,024 test vectors, exact"], ["Kernel tests on crafted packets", "33 pass"]];
  steps.forEach((r, i) => {
    const y = 1.35 + i * 1.4;
    box(s, 0.6, y, 5.9, 1.1, r[0], r[1]);
    if (i < 2) arrow(s, 3.35, y + 1.12, 0.4, 0.26, "arrow chain " + i, "DOWN_ARROW");
  });
  shot(s, "SS_DOCKER_IDS", 680, 77, [0, 0, 1, 1], 0.6, 5.6, 5.9, 0.75, "kernel tests: 33 passed");
  caption(s, "pytest tests/test_kernel.py -m kernel in the IDS image", 0.6, 6.45, 5.9);
  s.addChart(pres.charts.BAR, [
    { name: "DT", labels: ["mid-flow", "classifying (FIN)"], values: [67, 94] },
    { name: "XGB", labels: ["mid-flow", "classifying (FIN)"], values: [57, 251] },
    { name: "ALL", labels: ["mid-flow", "classifying (FIN)"], values: [56, 313] },
  ], Object.assign(chartStyle("ns per packet (BPF_PROG_TEST_RUN)", { dataLabelPosition: "outEnd", showLegend: true, legendPos: "b" }),
    { x: 6.9, y: 1.3, w: 5.83, h: 4.2, barDir: "col", barGrouping: "clustered", chartColors: ["1F3A5F", "F39200", "4F7CAC"], barGapWidthPct: 60 }));
  stat(s, 6.9, 5.65, 2.85, 1.2, "5,632 B", "translated; 3,241 B JIT", C.text2, C.background2, 24);
  stat(s, 9.88, 5.65, 2.85, 1.2, "9 ns", "not tracked (ARP etc.)", C.accent6, C.background2, 24);
}

// ============ 10. Live cycle ============
{
  const s = content("Task 2", "Live cycle: quiet on normal traffic", { speaker: A, time: "1:30",
    summary: ["60 s runs with DT, XGB, ALL: 118 to 120 flows classified, 0 malicious, 0 drops; each flow 5 to 7 packets, classified at its FIN.", "Stub model that always answers malicious, block 20 s, 30 s run: 68 packets, 2 classified, 2 malicious, 2 blocks, 57 drops; the two Malicious rows are 21 s apart."],
    notes: "In the Docker topology a client requests the two web servers once per second through the gateway, normal traffic only. In the 60-second runs with DT, XGB and ALL the program classified 118, 120 and 118 flows. None was malicious and no packet was dropped. Each classified flow had 5 to 7 packets and was classified at its FIN. To show the filter without an attack tool, we ran a stub model that always answers malicious, with a block time of 20 seconds. The first classified flow of the client blocked its source. The block expired after 20 seconds, the next classified client flow blocked the source again, and the run ended with 2 blocks and 57 dropped packets in 30 seconds. The two screenshots show the agent output: with the real model every classified flow is Normal, with the stub the two classified flows are Malicious, 21 seconds apart. So the filter works, and with a trained model it stays quiet on normal traffic." });
  const H = ["Run", "Time (s)", "Packets", "Classified", "Malicious", "Drops", "Blocks"];
  const D = [["DT, normal traffic", "60", "748", "118", "0", "0", "0"], ["XGB, normal traffic", "60", "744", "120", "0", "0", "0"], ["ALL, normal traffic", "60", "697", "118", "0", "0", "0"], ["DT, stub model, block 20 s", "30", "68", "2", "2", "57", "2"]];
  const rows = [H.map((h, i) => hcell(h, i ? "right" : "left"))].concat(D.map((r, ri) => r.map((v, i) => cell(v, i ? "right" : "left", ri === 3 ? { bold: true } : {}))));
  table(s, rows, 0.6, 1.35, 12.13, [3.7, 1.3, 1.4, 1.5, 1.5, 1.4, 1.33], 0.48);
  shot(s, "SS_T2_3", 1695, 170, [0.455, 0.14, 1, 0.455], 0.6, 4.05, 12.13, 0.8, "Agent output with ALL on normal traffic");
  caption(s, "ALL, normal traffic: every classified flow of the client 172.28.1.20 is Normal (DT: Normal, XGB: Normal)", 0.6, 5.0, 12.13);
  shot(s, "SS_T2_5", 1631, 100, [0.46, 0.4, 1, 0.95], 0.6, 5.5, 12.13, 0.8, "Agent output with the stub model");
  caption(s, "Stub model, block 20 s: the two classified client flows are Malicious, 21 s apart", 0.6, 6.3, 12.13);
}

// ============ 11. Replay ============
{
  const s = content("Task 2", "Replay: every DDoS flow dropped", { speaker: A, time: "1:15",
    summary: ["Test-split flows rebuilt as TCP packets from 10.99.0.0/16 to 172.28.2.10:80, injected with bpftool prog run into the pinned xdp_ids; nothing on the wire.", "Four ALL captures: 3 x 60 flows (30 of 30 DDoS dropped, 0 of 30 benign) and 1 x 49 flows (26 of 26 DDoS, 0 of 23 benign).", "Kernel test: 50 of 50 DDoS malicious, 0 of 50 benign. Inter-arrival times are not reproduced; test-split flows, so not an independent test."],
    notes: "Real attack traffic is not allowed, so we push dataset flows through the same attached kernel program. We rebuild flows of the test split as TCP packets from sources in 10.99.0.0/16 to 172.28.2.10, port 80, and inject them with bpftool prog run into the pinned program. The real flowmeter, the models and the blocklist produce the verdicts, and nothing is sent on the wire. In four live captures with mode ALL, every replayed DDoS flow was dropped and no benign flow was. Three captures replayed 60 flows each, 30 DDoS and 30 benign. The fourth replayed 49 flows, 26 DDoS and 23 benign, because we stopped it after 77 of the 120 seconds. A kernel test with 50 DDoS and 50 benign flows gives the same result. Two limits: packets in this test mode are microseconds apart, so the inter-arrival features are not reproduced, and the flows come from the test split, so this is consistent with the test metrics but not an independent test." });
  const flow = [["Rebuild", "test-split flows as TCP packets, sources in 10.99.0.0/16 to 172.28.2.10:80"], ["Inject", "bpftool prog run into the pinned xdp_ids program"], ["Verdicts", "real flowmeter, models and blocklist; nothing is sent on the wire"]];
  flow.forEach((r, i) => {
    const y = 1.4 + i * 1.5;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y, w: 5.5, h: 1.25, rectRadius: 0.08, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: "step " + r[0] });
    badge(s, 0.8, y + 0.38, 0.5, i + 1, C.text2);
    s.addText(r[0], { x: 1.5, y: y + 0.1, w: 4.4, h: 0.4, fontSize: 18, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
    s.addText(r[1], { x: 1.5, y: y + 0.5, w: 4.4, h: 0.7, fontSize: 14, color: C.text1, margin: 0, valign: "top", isTextBox: true });
  });
  const H = ["Capture", "Flows", "DDoS dropped", "Benign dropped"];
  const D = [["…190709", "60", "30 of 30", "0 of 30"], ["…191119", "60", "30 of 30", "0 of 30"], ["…191330", "60", "30 of 30", "0 of 30"], ["…230109", "49", "26 of 26", "0 of 23"]];
  const rows = [H.map((h, i) => hcell(h, i ? "right" : "left"))].concat(D.map((r) => r.map((v, i) => cell(v, i ? "right" : "left"))));
  table(s, rows, 6.5, 1.4, 6.23, [1.4, 1.0, 1.8, 2.03], 0.5);
  s.addText("Captures of 2026-12-08, mode ALL, files 20261208-…", { x: 6.5, y: 3.95, w: 6.23, h: 0.35, fontSize: 14, italic: true, color: C.accent4, margin: 0, isTextBox: true });
  stat(s, 6.5, 4.4, 6.23, 1.5, "50 of 50", "DDoS flows malicious in the kernel test, 0 of 50 benign", C.accent6);
  note(s, 0.6, 6.0, 12.13, 0.85, "Limit: inter-arrival times are not reproduced, and the flows come from the test split, so this is not an independent test.");
}

// ============ 12. Kernel proof ============
{
  const s = content("Task 2", "Proof: the decision is in the kernel", { speaker: A, time: "1:15",
    summary: ["bpftool net show dev ext0: ext0(3) generic id 469, so program 469 is attached in generic mode.", "stats map during capture 20261208-230109: 442 packets, 436 passed, 6 dropped, 78 flows classified, 6 malicious, 6 blocks added.", "blocklist map holds 6 keys, one per block; 2780979978 is 10.99.194.165."],
    notes: "These views were taken during the replay capture that started at 23:01:09 and show that the decision is made in the kernel. bpftool net show lists the XDP program with id 469 on ext0 in generic mode. The stats map, read from the pinned map, says: 442 valid IPv4 packets, 436 passed and 6 dropped, 78 flows classified, 6 of them malicious, and 6 blocks added. The blocklist map holds exactly six keys, as many as the blocks. A key is a blocked source address as a little-endian 32-bit number, and the first one, 2780979978, is 10.99.194.165, one of the replay sources. The value is the expiry time. Nobody in user space wrote these entries: the kernel program did. The config map, which we do not show here, holds mode 3, which is ALL, 20 XGBoost trees and a block time of 60 seconds, and the root node of the Decision Tree tests Fwd Packet Length Max against the threshold 21." });
  shot(s, "SS_K_5", 707, 381, [0, 0, 1, 0.95], 0.6, 1.35, 6.3, 3.45, "blocklist map dump");
  caption(s, "blocklist map: 6 keys, one per block (2780979978 = 10.99.194.165)", 0.6, 4.9, 6.3);
  shot(s, "SS_K_1", 469, 171, [0, 0, 1, 0.45], 7.3, 1.35, 5.43, 0.95, "bpftool net show");
  caption(s, "program 469 attached to ext0, generic mode", 7.3, 2.45, 5.43);
  stat(s, 7.3, 3.0, 2.65, 1.8, "78 classified", "6 malicious, 6 blocks added", C.text2, C.background2, 22);
  stat(s, 10.08, 3.0, 2.65, 1.8, "442 / 436 / 6", "packets, passed, dropped", C.accent1, C.background2, 22);
  shot(s, "SS_K_4", 1490, 51, [0, 0.53, 0.9, 0.86], 0.6, 5.55, 12.13, 0.5, "stats map counters");
  caption(s, "stats map counters during the capture 20261208-230109", 0.6, 6.15, 12.13);
  s.addText("The rebuilt program xdp_ids measures 5,632 B translated and 3,241 B JIT.", { x: 0.6, y: 6.5, w: 12.13, h: 0.4, fontSize: 14, color: C.text1, margin: 0, isTextBox: true });
}

// ============ 13. Live capture ============
{
  const s = content("Task 2", "Real captured traffic, 625 flows", { speaker: J, time: "1:30",
    summary: ["Wireshark on lab4_front to CICFlowMeter V4 to csv_kernel.py (10 features) to classify_test in the kernel.", "4,029 packets in about 171 s (340 TCP connections), 625 flows, all Normal for DT, XGB and ALL; kernel == Python on every row.", "Normal traffic only: no detection rate; CICFlowMeter replaces the in-kernel flowmeter and no blocklist is used."],
    notes: "To run the cycle once more with real captured packets, we captured the client traffic with Wireshark on the Docker bridge lab4_front. The capture holds 4,029 packets from about 171 seconds: 340 HTTP connections of the client plus a few SSDP packets. CICFlowMeter turned the capture into 625 flows. We used the Java version 4 that we built in Lab 2, because the course version was not available. Our script csv_kernel.py maps each row to the ten kernel features and runs classify_test in the kernel. A Python integer model re-checks every answer. DT, XGB and ALL classified all 625 rows and found no Malicious flow, and the kernel answers equal the Python model on every row. The screenshot shows the run with ALL. Limits: CICFlowMeter replaces the in-kernel flowmeter and no blocklist is used, so nothing is dropped. Only normal traffic was captured, as the task sheet allows, so this gives no detection rate. If the course CICFlowMeter is handed out, we should repeat the run." });
  const pipe = [["Wireshark", "bridge lab4_front"], ["CICFlowMeter V4", "packets to flows"], ["csv_kernel.py", "10 kernel features"], ["classify_test", "in the kernel"]];
  pipe.forEach((p, i) => {
    const x = 0.6 + i * 3.15;
    box(s, x, 1.35, 2.65, 1.1, p[0], p[1]);
    if (i < 3) arrow(s, x + 2.72, 1.72, 0.36, 0.36, "arrow pipe " + i);
  });
  stat(s, 0.6, 2.75, 2.85, 1.5, "4,029 packets", "captured in about 171 s", C.text2, C.background2, 20);
  stat(s, 3.62, 2.75, 2.85, 1.5, "625 flows", "from CICFlowMeter", C.text2, C.background2, 20);
  stat(s, 6.64, 2.75, 2.85, 1.5, "0 Malicious", "in DT, XGB and ALL", C.accent6, C.background2, 20);
  stat(s, 9.66, 2.75, 3.07, 1.5, "kernel = Python", "on every row", C.accent1, C.background2, 20);
  shot(s, "SS_LIVE_3", 1230, 121, [0, 0, 1, 0.93], 0.6, 4.55, 12.13, 1.25, "csv_kernel.py run with ALL");
  caption(s, "docker run of csv_kernel.py with ALL: classified 625 of 625 rows, Malicious 0, kernel == python on 625", 0.6, 5.95, 12.13);
  s.addText("Normal traffic only, so no detection rate. No blocklist is used, so nothing is dropped.", { x: 0.6, y: 6.4, w: 12.13, h: 0.4, fontSize: 14, color: C.text1, margin: 0, isTextBox: true });
}

// ============ 14. Task 3 ============
{
  const s = content("Task 3", "Task 3: web interface", { speaker: J, time: "1:15",
    summary: ["Page like the task sheet sample; Model dropdown and Replay field added.", "Listens only on 172.28.0.2:8080; mgmt0 is hidden in the interface list.", "Status line of the 30 s ALL run with Replay 20: 100 packets, 6 dropped, 18 classified, 6 malicious, 6 blocks."],
    notes: "Task 3 is the front end. We built the page of the task sheet sample, one file with HTML, CSS and JavaScript and no external libraries, and a small Python server that uses the same session class as the command-line agent. The page has the list of local interfaces, where mgmt0 is hidden so the page cannot attach a program to its own interface, a timespan from 1 to 3600 seconds, a model dropdown with DT, XGB and ALL, which we added, and a field for the number of replayed flows, from 0 to 100. Start and Stop control the capture. The Algorithm Output table shows source and destination address and port, the timestamp and the result, Normal or Malicious, and the Models column shows the verdict of each model. The screenshot is a 30-second ALL run with 20 replayed flows. The status line reads 100 packets, 6 dropped, 18 classified, 6 malicious and 6 blocks. The Malicious rows are the replayed 10.99 sources, and the client 172.28.1.20 stays Normal. The server listens only on 172.28.0.2, port 8080, so the client behind the XDP hook cannot reach it." });
  shot(s, "SS_T3_3", 1025, 862, [0, 0, 1, 0.56], 0.6, 1.35, 8.3, 3.7, "Web interface with an ALL capture");
  caption(s, "30 s, model ALL, Replay 20: controls, status line and the first rows", 0.6, 5.2, 8.3);
  stat(s, 0.6, 5.6, 8.3, 1.3, "6 malicious, 6 blocks", "status line: 100 packets, 6 dropped, 18 classified; the client stays Normal", C.accent5, C.background2, 20);
  bul(s, ["Interface dropdown, mgmt0 hidden", "Timespan 1 to 3600 s", "Model DT, XGB or ALL", "Replay 0 to 100 dataset flows", "Start and Stop", "Table: source and destination IP and port, timestamp, Normal or Malicious", "Listens only on 172.28.0.2:8080"], 9.3, 1.45, 3.43, 5.3, 16, 10);
}

// ============ 15. Task 4 ============
{
  const s = content("Task 4", "Task 4: Nginx, Apache, pinger", { speaker: J, time: "1:15",
    summary: ["Networks mgmt 172.28.0.0/24, front 172.28.1.0/24, back 172.28.2.0/24; nginx .10, apache .11, pinger .30, client .20, ids with mgmt0, ext0, int0.", "task4_check.sh: all checks PASSED, ping round trips below 1 ms, 0 % loss; docker compose ps shows all five services up."],
    notes: "Task 4 asks for containers for Nginx and Apache and a container that pings both. Our compose file starts these three services and also the IDS gateway and the client that Tasks 2 and 3 need. There are three networks: mgmt, front and back. The IDS container has an interface on each one, named mgmt0, ext0 and int0, and it forwards with NAT. Nginx is at 172.28.2.10, Apache at 172.28.2.11 and the pinger at 172.28.2.30 on the back network, and the client is at 172.28.1.20 on the front network. docker compose ps shows all five services up. The check script runs from the pinger: three pings each to both servers by name and by address, and an HTTP request to each. All checks pass, the ping round trips are below 1 ms and there is 0 percent loss." });
  const rows = [
    [hcell("Network"), hcell("Subnet"), hcell("Members")],
    [cell("mgmt"), cell("172.28.0.0/24"), cell("ids .2 (mgmt0)")],
    [cell("front"), cell("172.28.1.0/24"), cell("ids .2 (ext0), client .20")],
    [cell("back"), cell("172.28.2.0/24"), cell("ids .2 (int0), nginx .10, apache .11, pinger .30")],
  ];
  table(s, rows, 0.6, 1.4, 6.0, [1.3, 1.8, 2.9], 0.8);
  stat(s, 0.6, 4.9, 6.0, 1.6, "all checks PASSED", "ping by name and IP, HTTP to nginx and apache; ping below 1 ms, 0 % loss", C.accent6);
  const r15 = shot(s, "SS_T4_2", 829, 910, [0, 0.514, 0.8, 1], 6.95, 1.35, 5.78, 4.9, "task4_check.sh output");
  caption(s, "docker/task4_check.sh, end of the output", 6.95, r15.y + r15.h + 0.15, 5.78);
}

// ============ 16. Conclusion ============
{
  const meta = { speaker: BOTH, time: "1:30",
    summary: ["Findings: best case works in one XDP program; kernel = model; no false drop on normal traffic; all replayed DDoS flows blocked, no benign flow.", "Limits: payload-size rule from one attack file; ingress only; flows under 8 packets without FIN or RST never classified; replay is not an independent test; no attack tools, so no live detection rate.", "Questions."],
    notes: "To summarize, Aayush: the best case works. One XDP program of 5,632 translated bytes captures, measures, classifies and filters, and the kernel decides what the trained model decides: the integer models match the float models on all 22,818 test flows and the kernel matches Python on 1,024 vectors. Normal traffic caused no false drop, live and in the 625 captured flows, and in four replay captures every DDoS flow was blocked and no benign flow. Now the limits. Justlyn: the model is essentially a payload-size rule learned from one attack file, so the high F1 shows that this attack is easy to separate by request size, not how the models handle other attacks. XDP sees ingress only, so there are no backward features. Flows with fewer than 8 packets and no FIN or RST are never classified. The replay uses test-split flows and does not reproduce timing, and because the task sheet forbids attack tools we have no detection rate on live malicious traffic. Task 1, Task 3 and Task 4 are done, and the compose setup runs everything. Thank you, we are happy to take questions." };
  ensureSection("Conclusion");
  const s = pres.addSlide({ masterName: "CLOSING", sectionTitle: "Conclusion" });
  const title = "Conclusion and limitations";
  s.addText(title, { placeholder: "title" });
  s.addNotes("Speaker: " + meta.speaker + " (about " + meta.time + ").\n\n" + meta.notes);
  SLIDES.push({ title, ...meta });
  s.addText("Questions?", { x: 0.6, y: 5.6, w: 4.0, h: 0.8, fontSize: 34, bold: true, color: C.background1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  s.addText("Aayush Kapoor · Justlyn Kaniyanthara Johnson", { x: 0.6, y: 6.4, w: 4.1, h: 0.6, fontSize: 14, color: C.background2, margin: 0, valign: "top", isTextBox: true });
  s.addText("Findings", { x: 5.5, y: 0.6, w: 7.3, h: 0.45, fontSize: 22, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  bul(s, ["The best case works in one XDP program of 5,632 B", "Kernel = model: integer models match the float models, the kernel matches Python", "No false drop on normal traffic, live and captured (625 flows)", "Replay: every DDoS flow blocked in four captures, no benign flow"], 5.5, 1.15, 7.3, 2.2, 16, 8);
  s.addText("Limitations", { x: 5.5, y: 3.5, w: 7.3, h: 0.45, fontSize: 22, bold: true, color: C.accent1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  bul(s, ["The model is essentially a payload-size rule from one attack file", "Ingress only: no backward features", "Flows under 8 packets without FIN or RST are never classified", "Replay uses test-split flows; no attack tools, so no live detection rate"], 5.5, 4.05, 7.3, 2.6, 16, 8);
}

// ---------- Presentation.md ----------
function writeMd() {
  const secs = (s) => { const [m, sec] = s.time.split(":").map(Number); return m * 60 + sec; };
  const total = SLIDES.reduce((t, s) => t + secs(s), 0);
  const per = {};
  SLIDES.forEach((s) => { const names = s.speaker.split(", "); names.forEach((n) => { per[n] = (per[n] || 0) + secs(s) / names.length; }); });
  const fmt = (t) => Math.floor(t / 60) + ":" + String(Math.round(t % 60)).padStart(2, "0");
  const nums = (name) => SLIDES.map((s, i) => [s, i + 1]).filter(([s]) => s.speaker === name).map(([, i]) => i).join(", ");
  const shared = SLIDES.map((s, i) => [s, i + 1]).filter(([s]) => s.speaker === BOTH).map(([, i]) => i).join(", ");
  let md = "# Lab 4 Presentation: DDoS Defense with eBPF/XDP (Group 8)\n\n**Security Insider Lab I, Uni Passau, Group 8**\nJustlyn Kaniyanthara Johnson (121024), Aayush Kapoor (120957), presentation 16 December 2026\n\n" +
    "Deck: `G8.Lab4.Presentation.pptx` (" + SLIDES.length + " slides), built by `build_deck.js`. Source: `G8.Report4.pdf`; every number comes from the report. The scripts below are the speaker notes of each slide.\n\n" +
    "Time budget: about 20 minutes. Planned total " + fmt(total) + ". Aayush Kapoor presents slides " + nums(A) + " (about " + fmt(per[A]) + " including half of the conclusion), Justlyn Kaniyanthara Johnson presents slides " + nums(J) + " (about " + fmt(per[J]) + " including half of the conclusion); the conclusion, slide " + shared + ", is shared.\n\n" +
    "| Slide | Title | Speaker | Time |\n|---|---|---|---|\n";
  SLIDES.forEach((s, i) => { md += "| " + (i + 1) + " | " + s.title + " | " + s.speaker + " | " + s.time + " |\n"; });
  md += "\n---\n\n";
  SLIDES.forEach((s, i) => {
    md += "## Slide " + (i + 1) + ". " + s.title + "\n\n**Speaker:** " + s.speaker + " · **Time:** about " + s.time + "\n\n";
    if (s.summary) md += s.summary.map((t) => "- " + t).join("\n") + "\n\n";
    md += "**Script.** " + s.notes + "\n\n";
  });
  fs.writeFileSync(MD, md);
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  writeMd();
  console.log(SHOTS.join("\n"));
  console.log("wrote", OUT);
})();
