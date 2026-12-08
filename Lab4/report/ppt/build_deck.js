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
const LOGO = { path: path.join(REPORT, "images/uni-logo.png"), x: SW - 0.45 - 2.1, y: 0.3, w: 2.1, h: 2.1 * 133 / 500 };
const FOOT = "Group 8 · Security Insider Lab I · Lab 4";

// ---------- layouts ----------
pres.defineSlideMaster({
  title: "TITLE",
  background: { color: C.background1 },
  objects: [
    { rect: { x: 0, y: 0, w: 8.2, h: SH, fill: { color: C.text2 } } },
    { image: LOGO },
    { placeholder: { options: { name: "title", type: "title", x: 0.7, y: 1.0, w: 7.0, h: 3.0,
        fontSize: 38, bold: true, color: C.background1, align: "left", valign: "bottom", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.7, y: 4.35, w: 7.0, h: 2.4,
        fontSize: 18, color: C.background2, valign: "top", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background1 },
  margin: [0.5, 0.5, 0.7, 0.5],
  objects: [
    { image: LOGO },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.3, w: 9.9, h: 0.8,
        fontSize: 30, bold: true, color: C.text2, align: "left", valign: "middle", margin: 0 }, text: "" } },
    { text: { text: FOOT, options: { x: 0.6, y: 7.05, w: 6, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 } } },
  ],
  slideNumber: { x: 12.2, y: 7.05, w: 0.7, h: 0.3, fontSize: 10, color: C.accent4, align: "right" },
});
pres.defineSlideMaster({
  title: "CLOSING",
  background: { color: C.background1 },
  objects: [
    { rect: { x: 0, y: 0, w: 5.0, h: SH, fill: { color: C.text2 } } },
    { image: LOGO },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.6, w: 3.9, h: 1.4,
        fontSize: 34, bold: true, color: C.background1, align: "left", valign: "top", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.2, y: 7.05, w: 0.7, h: 0.3, fontSize: 10, color: C.accent4, align: "right" },
});

// ---------- helpers ----------
const shadow = () => ({ type: "outer", color: "000000", opacity: 0.15, blur: 6, offset: 2, angle: 90 });
const SLIDES = []; // data for Presentation.md
const SECS = new Set();
function ensureSection(name) { if (!SECS.has(name)) { pres.addSection({ title: name }); SECS.add(name); } }

function content(section, title, meta) {
  ensureSection(section);
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  SLIDES.push({ title, ...meta });
  s.addNotes(`Speaker: ${meta.speaker} (about ${meta.time}).\n\n${meta.notes}`);
  // speaker chip next to the footer
  s.addText(meta.speaker, { x: 8.2, y: 7.05, w: 3.8, h: 0.3, fontSize: 10, color: C.accent4, align: "right", margin: 0, isTextBox: true, objectName: "speaker" });
  return s;
}

// fit image into a box, centred; returns the placed rectangle
function img(s, file, pw, ph, x, y, w, h, name) {
  const r = Math.min(w / pw, h / ph);
  const iw = pw * r, ih = ph * r;
  const ix = x + (w - iw) / 2, iy = y + (h - ih) / 2;
  s.addShape(pres.shapes.RECTANGLE, { x: ix - 0.04, y: iy - 0.04, w: iw + 0.08, h: ih + 0.08,
    fill: { color: C.background1 }, line: { color: C.background2, width: 1 }, shadow: shadow(), objectName: name + " frame" });
  s.addImage({ path: file, x: ix, y: iy, w: iw, h: ih, altText: name, objectName: name });
  return { x: ix, y: iy, w: iw, h: ih };
}
function caption(s, text, x, y, w, align = "left") {
  s.addText(text, { x, y, w, h: 0.3, fontSize: 12, italic: true, color: C.accent4, margin: 0, align, isTextBox: true });
}
function stat(s, x, y, w, h, value, label, color = C.text2, fill = C.background2, vsize = 30) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: fill }, objectName: "stat " + label });
  s.addText(value, { x: x + 0.2, y: y + 0.1, w: w - 0.4, h: h * 0.5, fontSize: vsize, bold: true, color, fontFace: THEME.headFontFace, margin: 0, valign: "bottom", isTextBox: true });
  s.addText(label, { x: x + 0.2, y: y + 0.1 + h * 0.5, w: w - 0.4, h: h * 0.5 - 0.2, fontSize: 14, color: C.text1, margin: 0, valign: "top", isTextBox: true });
}
function card(s, x, y, w, h, head, lines, headColor = C.text2) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: "card " + head });
  s.addText(head, { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.4, fontSize: 18, bold: true, color: headColor, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  s.addText(lines.map((t, i) => ({ text: t, options: { breakLine: i < lines.length - 1 } })),
    { x: x + 0.2, y: y + 0.58, w: w - 0.4, h: h - 0.7, fontSize: 14, color: C.text1, valign: "top", paraSpaceAfter: 4, margin: 0, isTextBox: true });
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


// ---------- extra helpers ----------
function bul(s, items, x, y, w, h, size = 14, gap = 6) {
  s.addText(items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } })),
    { x, y, w, h, fontSize: size, color: C.text1, valign: "top", paraSpaceAfter: gap, margin: 0, isTextBox: true });
}
function box(s, x, y, w, h, head, sub, fill = C.background2, hc = C.text2, top = false) {
  if (top) {
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: fill }, objectName: "box " + head });
    s.addText(head, { x: x + 0.2, y: y + 0.1, w: w - 0.4, h: 0.5, fontSize: 20, bold: true, color: hc, fontFace: THEME.headFontFace, margin: 0, valign: "top", isTextBox: true });
    s.addText(sub, { x: x + 0.2, y: y + 0.65, w: w - 0.4, h: h - 0.75, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
    return;
  }
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: fill }, objectName: "box " + head });
  s.addText(head, { x: x + 0.15, y: y + 0.08, w: w - 0.3, h: sub ? h * 0.5 : h - 0.16, fontSize: 16, bold: true, color: hc, fontFace: THEME.headFontFace, margin: 0, valign: sub ? "bottom" : "middle", isTextBox: true });
  if (sub) s.addText(sub, { x: x + 0.15, y: y + 0.08 + h * 0.5, w: w - 0.3, h: h * 0.5 - 0.16, fontSize: 14, color: C.text1, margin: 0, valign: "top", isTextBox: true });
}
function arrow(s, x, y, w, h, name, dir = "RIGHT_ARROW") {
  s.addShape(pres.shapes[dir], { x, y, w, h, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: name });
}
const WARM = "FDF1DC";

// ============ 1. Title ============
{
  const meta = { speaker: A, time: "0:20",
    notes: "Welcome. This is Lab 4 of the Security Insider Lab, group 8. We moved the DDoS detection of Lab 3 into the Linux kernel. One XDP program captures packets, computes flow features, classifies each flow and drops the traffic of malicious sources. I present the kernel cycle, and Justlyn presents Task 1, the live capture, the web interface and Docker. The three numbers on the right are the result: one XDP program, an F1 score of 0.9991 for the Decision Tree and 0.9989 for XGBoost on 33,463 test flows, and 30 of 30 replayed DDoS flows blocked with none of the 30 benign flows." };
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
  SLIDES.push({ title, ...meta, summary: ["Headline numbers: one XDP program; F1 0.9991 (DT) and 0.9989 (XGBoost) on 33,463 test flows; 30 of 30 replayed DDoS flows blocked, 0 of 30 benign."] });
  stat(s, 8.9, 2.5, 3.9, 1.4, "1 XDP program", "capture, flowmeter, DT + XGBoost, filter", C.text2, C.background2, 28);
  stat(s, 8.9, 4.05, 3.9, 1.4, "F1 0.9991 / 0.9989", "DT / XGBoost on 33,463 test flows", C.accent6, C.background2, 28);
  stat(s, 8.9, 5.6, 3.9, 1.4, "30 of 30", "DDoS flows blocked, none of 30 benign", C.accent1, C.background2, 28);
}

// ============ 2. Best case ============
{
  const s = content("Introduction", "Best case: classifier and filter in the kernel", { speaker: A, time: "0:30",
    summary: ["Three cases on the task sheet; we build the best case.", "Presenters: Task 1 (J), real-time cycle (A), live capture (J), Task 3 (J), Task 4 (J)."],
    notes: "The task sheet lists three cases. In the acceptable case the classifier runs in user space and the filter in the kernel. In the best case the classifier and the filter both run in the kernel. In the also acceptable case any classifier can be combined with any filtering. We built the best case, so user space only loads the model and shows results. Below are our parts: Justlyn covers Task 1, the live capture, Task 3 and Task 4, and I cover the real-time cycle. The task sheet forbids attack tools, so we show the filter without one." });
  box(s, 0.6, 1.4, 3.9, 2.4, "Acceptable", "Classifier at user level, XDP filter at kernel level", C.background2, C.text2, true);
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 4.72, y: 1.4, w: 3.9, h: 2.4, rectRadius: 0.08, fill: { color: WARM }, line: { color: C.accent1, width: 2 }, shadow: shadow(), objectName: "best case card" });
  s.addText("Best case (ours)", { x: 4.92, y: 1.5, w: 3.5, h: 0.5, valign: "top", margin: 0, fontSize: 20, bold: true, color: C.accent1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  s.addText("Classifier at kernel level and XDP filter at kernel level, in one XDP program", { x: 4.92, y: 2.05, w: 3.5, h: 1.65, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
  box(s, 8.84, 1.4, 3.9, 2.4, "Also acceptable", "Any classifier with any filtering", C.background2, C.text2, true);
  s.addText("Our tasks and presenters", { x: 0.6, y: 4.1, w: 12.1, h: 0.45, fontSize: 20, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  const tasks = [["Task 1", "xdp-tools", "Justlyn"], ["Task 2", "Real-time cycle", "Aayush"], ["Task 2", "Live capture with CICFlowMeter", "Justlyn"], ["Task 3", "Web interface", "Justlyn"], ["Task 4", "Docker", "Justlyn"]];
  tasks.forEach((t, i) => {
    const x = 0.6 + i * 2.45;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 4.75, w: 2.3, h: 1.55, rectRadius: 0.08, fill: { color: C.background2 }, line: { color: C.background2 }, objectName: "task chip " + i });
    s.addText(t[0], { x: x + 0.15, y: 4.85, w: 2.0, h: 0.4, fontSize: 18, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
    s.addText(t[1], { x: x + 0.15, y: 5.3, w: 2.0, h: 0.55, fontSize: 14, color: C.text1, margin: 0, valign: "top", isTextBox: true });
    s.addText(t[2], { x: x + 0.15, y: 5.88, w: 2.0, h: 0.3, fontSize: 14, italic: true, color: C.accent1, margin: 0, isTextBox: true });
  });
}

// ============ 3. Task 1 ============
{
  const s = content("Task 1", "Task 1: xdp-filter and xdpdump in a sandbox", { speaker: J, time: "0:50",
    summary: ["xdp-tools v1.6.3-32-g92a9828 built and installed.", "Sandbox: netns lab4t1, veth t1-host 10.10.0.1/24 and t1-ns 10.10.0.2/24, generic mode, trap cleanup.", "IP rule drops the ping, xdpdump shows XDP_DROP, poll counts 16 XDP_DROP packets, then unload."],
    notes: "Task 1 is the configuration of xdp-tools. We built version v1.6.3-32-g92a9828 and installed it. All commands run in a sandbox: a network namespace called lab4t1 with a veth pair, the host end t1-host at 10.10.0.1/24 and the namespace end t1-ns at 10.10.0.2/24, in generic mode. A trap removes everything when the script ends, so the main uplink is never touched. The left screenshot shows the source-IP rule and the status counters, and the ping loses all packets. The right one shows xdpdump with entry and exit records, and the exit action is XDP_DROP. The poll command counted 16 packets as XDP_DROP in every period, and then we unloaded the program. xdp-filter is a static filter with no flows and no classifier, so Task 2 builds what is missing." });
  bul(s, ["xdp-tools v1.6.3-32-g92a9828 built and installed", "Sandbox: netns lab4t1, veth t1-host 10.10.0.1/24 to t1-ns 10.10.0.2/24, generic (skb) mode, trap cleanup"], 0.6, 1.3, 5.9, 1.4);
  bul(s, ["An IP rule drops the ping, a port rule drops the web reply", "xdpdump entry and exit shows XDP_DROP; poll counts 16 XDP_DROP packets; then unload"], 6.8, 1.3, 5.9, 1.4);
  img(s, SS("SS_T1_4"), 746, 674, 0.6, 2.85, 3.85, 3.5, "xdp-filter IP rule and status");
  img(s, SS("SS_T1_5"), 1121, 882, 4.6, 2.85, 4.45, 3.5, "xdpdump entry and exit with XDP_DROP");
  caption(s, "IP rule and status", 0.6, 6.5, 3.85, "center");
  caption(s, "xdpdump entry and exit: XDP_DROP", 4.6, 6.5, 4.45, "center");
  box(s, 9.4, 2.85, 3.3, 3.5, "What is missing", "xdp-filter is static: no flows, no classifier. Task 2 builds the rest.", WARM, C.accent1, true);
}

// ============ 4. Architecture ============
{
  const s = content("Task 2", "One XDP program does the whole cycle", { speaker: A, time: "0:50",
    summary: ["client 172.28.1.20 to ext0: capture, blocklist, flowmeter, classify, filter; XDP_PASS to int0 and nginx 172.28.2.10 or apache 172.28.2.11.", "User space (agent.py, webui.py) uses bpftool; browser reaches mgmt0:8080.", "Internal errors fail open."],
    notes: "This is the data path of the best case. The client at 172.28.1.20 sends HTTP requests through an IDS container that works as an inline gateway. On the interface ext0, one XDP program runs five stages. It captures the packet at the XDP hook, checks the blocklist, updates the flow in a kernel map, classifies the flow with the trees stored in maps, and blocks and drops a source that is classified as malicious. Packets that pass are forwarded through int0 to nginx at 172.28.2.10 and apache at 172.28.2.11. User space is only the agent and the web interface. They call bpftool to load the model and read the maps, and the browser reaches the interface on mgmt0, port 8080. All internal errors fail open, so the packet passes." });
  box(s, 0.6, 3.35, 1.9, 1.2, "client", "172.28.1.20");
  arrow(s, 2.6, 3.7, 0.55, 0.5, "arrow client");
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 3.25, y: 1.3, w: 5.5, h: 4.6, rectRadius: 0.1, fill: { color: C.background2 }, line: { color: C.text2, width: 1.5 }, objectName: "xdp panel" });
  s.addText("xdp_ids on ext0", { x: 3.5, y: 1.38, w: 5.0, h: 0.45, fontSize: 20, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  const st = [["capture", "XDP hook, before the IP stack"], ["blocklist", "source blocked? drop"], ["flowmeter", "per-flow counters in a map"], ["classify", "DT / XGBoost trees in maps"], ["filter", "malicious: block source, drop"]];
  st.forEach((r, i) => {
    const y = 1.95 + i * 0.77;
    badge(s, 3.5, y + 0.07, 0.5, i + 1, i === 4 ? C.accent5 : C.text2);
    s.addText(r[0], { x: 4.15, y, w: 1.6, h: 0.64, fontSize: 16, bold: true, color: C.text2, margin: 0, valign: "middle", isTextBox: true });
    s.addText(r[1], { x: 5.75, y, w: 2.9, h: 0.64, fontSize: 14, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
  });
  arrow(s, 8.85, 3.0, 0.6, 0.5, "arrow pass");
  s.addText("XDP_PASS to int0", { x: 8.8, y: 3.55, w: 1.0, h: 0.8, fontSize: 14, bold: true, color: C.accent1, margin: 0, align: "center", isTextBox: true });
  box(s, 9.9, 1.9, 2.8, 1.2, "nginx", "172.28.2.10");
  box(s, 9.9, 3.35, 2.8, 1.2, "apache", "172.28.2.11");
  s.addText("Internal errors fail open: the packet passes.", { x: 9.9, y: 4.75, w: 2.8, h: 0.9, fontSize: 14, italic: true, color: C.accent4, margin: 0, valign: "top", isTextBox: true });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 6.05, w: 12.1, h: 0.85, rectRadius: 0.08, fill: { color: WARM }, line: { color: WARM }, objectName: "user space strip" });
  s.addText("User space: agent.py and webui.py use bpftool to load the model and read the maps. Browser on the host: mgmt0:8080.", { x: 0.8, y: 6.08, w: 11.7, h: 0.79, fontSize: 16, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
}

// ============ 5. Features ============
{
  const s = content("Task 2", "Ten forward features, integer trees", { speaker: A, time: "0:45",
    summary: ["XDP sees ingress only: forward direction only.", "Ten features; Destination Port and Init_Win_bytes_forward excluded as shortcuts.", "Integer rule: x_int = floor(x * s); DT T = floor(t * s); XGB T = ceil(t * s) - 1; left iff x_int <= T.", "387 nodes, 24 bytes each."],
    notes: "XDP runs on ingress only, so the program sees the client-to-server direction of a flow and never the replies. Backward and bidirectional features of the dataset would mean something different if we computed them in the kernel, so we use ten forward features that the kernel computes exactly with integer arithmetic. We left out two features on purpose: the destination port, because nearly all DDoS flows go to port 80, which is the port of our demo servers, and Init_Win_bytes_forward, which is a fingerprint of the 2017 attack hosts. eBPF has no floating point, so we train on raw values and convert each threshold to an integer: x_int is the floor of x times the scale, the Decision Tree threshold is the floor of t times the scale, and for XGBoost it is the ceiling minus one. The kernel rule is always left if x_int is at most T. XGBoost leaves are stored as integers times 2 to the 16. The exported model has 387 nodes of 24 bytes each." });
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
  s.addText("387 nodes in total, 24 bytes each", { x: 8.25, y: 5.8, w: 4.2, h: 0.8, fontSize: 16, bold: true, color: C.accent1, margin: 0, valign: "bottom", isTextBox: true });
}

// ============ 6. Training ============
{
  const s = content("Task 2", "Training: depth on validation, F1 on test", { speaker: A, time: "0:45",
    summary: ["DT depth 6, XGBoost 20 trees depth 4, chosen on validation (smallest depth within 0.0005 of the best F1).", "Test F1 0.9991 (DT) and 0.9989 (XGBoost); integer models have identical confusion matrices.", "About 99 % of the importance sits in two payload-size features.", "Within about 0.001 of the 59-feature Lab 3 models."],
    notes: "We train a Decision Tree and an XGBoost model with 20 trees and no early stopping, so exactly 20 trees go to the kernel. The depth is chosen on the validation split: the smallest depth whose validation F1 is within 0.0005 of the best. That gives depth 6 for the Decision Tree and depth 4 for XGBoost. The test split is used once. The Decision Tree reaches an F1 of 0.9991 with 4 false alarms and 32 missed attacks, and XGBoost reaches 0.9989 with 11 false alarms and 31 missed attacks. The integer models have the same confusion matrices as the floating-point models. Two payload-size features, the largest forward payload and the total forward payload, carry about 99 percent of the importance. That is why ten features are enough, and it is also the main limit of the model. The scores are within about 0.001 of the Lab 3 models that use 59 features." });
  const H = ["Model", "Acc", "Prec", "Rec", "F1", "ROC-AUC", "TP", "TN", "FP", "FN"];
  const D = [["Decision Tree (d6)", "0.9989", "0.9998", "0.9983", "0.9991", "0.9999", "19170", "14257", "4", "32"],
             ["XGBoost (20 trees, d4)", "0.9987", "0.9994", "0.9984", "0.9989", "0.9998", "19171", "14250", "11", "31"]];
  const rows = [H.map((h, i) => hcell(h, i ? "right" : "left"))].concat(D.map((r) => r.map((v, i) => cell(v, i ? "right" : "left"))));
  table(s, rows, 0.6, 1.4, 12.1, [3.1, 0.95, 0.95, 0.95, 0.95, 1.3, 1.0, 1.0, 0.95, 0.95], 0.6);
  s.addText("Test metrics on 33,463 flows; DDoS is the positive class. The integer models have identical confusion matrices.", { x: 0.6, y: 3.35, w: 12.1, h: 0.4, fontSize: 14, italic: true, color: C.accent4, margin: 0, isTextBox: true });
  stat(s, 0.6, 4.0, 3.9, 1.7, "about 99 %", "of the importance sits in two payload-size features", C.accent1);
  stat(s, 4.72, 4.0, 3.9, 1.7, "within 0.001", "of the 59-feature Lab 3 models, with 10 features", C.accent6, C.background2, 28);
  stat(s, 8.84, 4.0, 3.9, 1.7, "d6 and d4", "DT depth and XGBoost depth, chosen on validation", C.text2, C.background2, 28);
  s.addText("Fwd Packet Length Max and Total Length of Fwd Packets carry the decision, so the kernel model is essentially a payload-size rule.", { x: 0.6, y: 6.0, w: 12.1, h: 0.8, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
}

// ============ 7. Verification and cost ============
{
  const s = content("Task 2", "The kernel decides what the model decides", { speaker: A, time: "0:50",
    summary: ["Python integer evaluator = float model on 33,463 test rows, 100 %, max margin error 4.5e-5.", "Kernel classify_test = Python on 1,024 vectors, exact; 18 kernel tests pass.", "Chart: ns per packet; xdp_ids 5,664 B translated, 3,263 B JIT."],
    notes: "We check three links. First, the Python integer evaluator agrees with the floating-point model on all 33,463 test rows, 100 percent, and the largest XGBoost margin error is 4.5 times 10 to the minus 5. Second, a second program in the same object, classify_test, evaluates 1,024 test vectors in the kernel, and the results equal the Python evaluator exactly. Third, 18 kernel tests run the real program on crafted packets, and all of them pass. Together this means the kernel decides what the trained model decides. The chart shows the average time per packet. A packet in the middle of a flow costs between 60 and 82 nanoseconds. A classifying packet costs 120 nanoseconds with the Decision Tree, 366 with XGBoost and 542 with ALL, about the sum of both. Classification happens once per flow, so this cost is small. The verifier accepts the program with 5,664 bytes translated and 3,263 bytes JIT-compiled." });
  const steps = [["Python integer = float model", "33,463 test rows, 100 % agree, max margin error 4.5 · 10⁻⁵"], ["Kernel classify_test = Python", "1,024 test vectors, exact"], ["Kernel tests on crafted packets", "18 pass"]];
  steps.forEach((r, i) => {
    const y = 1.4 + i * 1.8;
    box(s, 0.6, y, 5.6, 1.35, r[0], r[1]);
    if (i < 2) arrow(s, 3.15, y + 1.4, 0.5, 0.35, "arrow chain " + i, "DOWN_ARROW");
  });
  s.addChart(pres.charts.BAR, [
    { name: "DT", labels: ["mid-flow", "classifying (FIN)"], values: [61, 120] },
    { name: "XGB", labels: ["mid-flow", "classifying (FIN)"], values: [82, 366] },
    { name: "ALL", labels: ["mid-flow", "classifying (FIN)"], values: [60, 542] },
  ], { x: 6.6, y: 1.3, w: 6.1, h: 4.9, barDir: "col", barGrouping: "clustered", chartColors: ["1F3A5F", "F39200", "4F7CAC"],
    showTitle: true, title: "ns per packet (BPF_PROG_TEST_RUN)", titleFontSize: 14, titleColor: "1B2433", titleFontFace: "+mn-lt",
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 12, dataLabelFontFace: "+mn-lt", dataLabelColor: "1B2433",
    catAxisLabelFontSize: 12, catAxisLabelFontFace: "+mn-lt", catAxisLabelColor: "1B2433", valAxisLabelFontSize: 12, valAxisLabelFontFace: "+mn-lt", valAxisLabelColor: "6B7280",
    valGridLine: { color: "D9DEE5", size: 0.5 }, catGridLine: { style: "none" }, showLegend: true, legendPos: "b", legendFontSize: 12, legendFontFace: "+mn-lt", legendColor: "1B2433", barGapWidthPct: 60 });
  caption(s, "xdp_ids: 5,664 B translated, 3,263 B JIT. Classification runs once per flow.", 6.6, 6.35, 6.1);
}

// ============ 8. Live cycle ============
{
  const s = content("Task 2", "Live cycle: normal traffic and the filter", { speaker: A, time: "0:45",
    summary: ["60 s runs with DT, XGB, ALL: 118 flows classified, 0 malicious, 0 drops.", "Stub model that always answers malicious, block 20 s: 2 malicious, 55 drops, 2 blocks; the client times out while blocked."],
    notes: "In the Docker topology a client requests the two web servers once per second through the gateway, normal traffic only. In 60-second runs with DT, XGB and ALL the program classified 118 flows each. None was malicious and no packet was dropped. To show the filter without an attack tool, we ran a stub model that always answers malicious, with a block time of 20 seconds. The first classified flow of the client blocked its source, 55 packets were dropped in 30 seconds, and the source was blocked a second time after the first block expired. The screenshot shows the client log. Requests fail with a timeout while the source is blocked and succeed in between. So the filter works, and with a good model it stays quiet on normal traffic." });
  const H = ["Run", "Time (s)", "Packets", "Classified", "Malicious", "Drops", "Blocks"];
  const D = [["DT, normal traffic", "60", "703", "118", "0", "0", "0"], ["XGB, normal traffic", "60", "701", "118", "0", "0", "0"], ["ALL, normal traffic", "60", "710", "118", "0", "0", "0"], ["DT, stub model, block 20 s", "30", "66", "2", "2", "55", "2"]];
  const rows = [H.map((h, i) => hcell(h, i ? "right" : "left"))].concat(D.map((r, ri) => r.map((v, i) => cell(v, i ? "right" : "left", ri === 3 ? { bold: true } : {}))));
  table(s, rows, 0.6, 1.4, 7.65, [2.3, 0.85, 0.9, 1.0, 1.0, 0.75, 0.85], 0.62);
  bul(s, ["Normal traffic: no Malicious verdict and no drop; each classified flow had 5 to 7 packets and was classified at its FIN", "Stub model that always answers malicious: the client is blocked, 55 packets dropped", "The client times out while blocked and recovers in between"], 0.6, 4.75, 7.5, 2.1, 14, 6);
  img(s, SS("SS_T2_5"), 433, 491, 8.5, 1.3, 4.2, 5.1, "Client log during the filter demo");
  caption(s, "Client log: FAIL while blocked, OK in between", 8.5, 6.5, 4.2, "center");
}

// ============ 9. Replay ============
{
  const s = content("Task 2", "Replay of dataset flows through the live program", { speaker: A, time: "0:35",
    summary: ["Test-split flows rebuilt as TCP packets from 10.99.0.0/16 to 172.28.2.10:80, injected with bpftool prog run into the pinned xdp_ids; nothing on the wire.", "Three ALL captures: all DDoS flows dropped, no benign flow dropped.", "Kernel test: 50 of 50 DDoS malicious, 0 of 50 benign. Inter-arrival times are not reproduced."],
    notes: "Real attack traffic is not allowed, so we push dataset flows through the same attached kernel program. We rebuild flows of the test split as TCP packets from sources in 10.99.0.0/16 to 172.28.2.10, port 80, and inject them with bpftool prog run into the pinned program. The real flowmeter, the models and the blocklist produce the verdicts, and nothing is sent on the wire. In three live captures with mode ALL, every replayed DDoS flow was dropped and no benign flow was dropped. A kernel test with 50 DDoS and 50 benign flows gives the same result: all 50 DDoS flows are malicious and none of the benign flows. One limit: packets in this test mode are microseconds apart, so the inter-arrival features are not reproduced." });
  bul(s, ["Test-split flows are rebuilt as TCP packets from sources in 10.99.0.0/16 to 172.28.2.10:80", "bpftool prog run injects them into the pinned xdp_ids program", "The real flowmeter, models and blocklist give the verdicts", "Nothing is sent on the wire"], 0.6, 1.4, 5.4, 4.2, 16, 10);
  const H = ["Capture", "DDoS replayed", "DDoS dropped", "Benign replayed", "Benign dropped"];
  const D = [["20261126-180119", "30", "30", "30", "0"], ["20261126-180431", "30", "30", "30", "0"], ["20261126-180721", "13", "13", "17", "0"]];
  const rows = [H.map((h, i) => hcell(h, i ? "right" : "left"))].concat(D.map((r) => r.map((v, i) => cell(v, i ? "right" : "left"))));
  table(s, rows, 6.3, 1.4, 6.4, [1.9, 1.1, 1.1, 1.15, 1.15], 0.62);
  stat(s, 6.3, 4.1, 6.4, 1.4, "50 of 50", "DDoS flows malicious in the kernel test, 0 of 50 benign", C.accent6, C.background2, 30);
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 5.85, w: 12.1, h: 0.95, rectRadius: 0.08, fill: { color: WARM }, line: { color: WARM }, objectName: "limit card" });
  s.addText("Limit: inter-arrival times are not reproduced, and the flows come from the test split. This is not a test of timing or of a new attack.", { x: 0.85, y: 5.88, w: 11.6, h: 0.89, fontSize: 16, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
}

// ============ 10. Kernel proof ============
{
  const s = content("Task 2", "Proof: program, maps and counters in the kernel", { speaker: A, time: "0:35",
    summary: ["bpftool net show: xdp_ids attached to ext0 in generic mode.", "bpftool prog show: verified and JIT-compiled, 5,664 B and 3,263 B.", "Stats counters and the blocklist map are filled by the kernel program."],
    notes: "These screenshots show that the decision is made in the kernel. The first one, bpftool net show, lists the XDP program attached to ext0 in generic mode. The second, bpftool prog show, shows the program verified and JIT-compiled, with 5,664 bytes translated and 3,263 bytes JIT. The stats counters in the wide screenshot are read from the pinned map: classified flows, malicious flows, blocks added and dropped packets are all above zero. The blocklist map on the left holds the blocked source addresses, written by the kernel program itself, each with an expiry time. After the capture the program is detached cleanly." });
  img(s, SS("SS_K_5"), 624, 459, 0.6, 1.3, 4.6, 3.4, "blocklist map dump");
  caption(s, "blocklist map: blocked sources and expiry", 0.6, 4.8, 4.6, "center");
  img(s, SS("SS_K_1"), 598, 195, 5.6, 1.3, 4.9, 1.7, "bpftool net show");
  caption(s, "xdp_ids attached to ext0, generic mode", 5.6, 3.1, 4.9);
  img(s, SS("SS_K_2"), 681, 117, 5.6, 3.55, 7.1, 1.25, "bpftool prog show");
  caption(s, "xdp_ids verified and JIT-compiled", 5.6, 4.9, 7.1);
  img(s, SS("SS_K_4"), 1474, 71, 0.6, 5.5, 12.1, 0.6, "stats counters");
  caption(s, "Counters of the program: classified, malicious, blocks added, drops", 0.6, 6.25, 12.1);
}

// ============ 11. Live capture ============
{
  const s = content("Task 2", "Real captured traffic through CICFlowMeter", { speaker: J, time: "0:50",
    summary: ["Wireshark on lab4_front to CICFlowMeter V4 to csv_kernel.py (10 features) to classify_test in the kernel.", "4,029 packets in about 171 s, 625 flows, 0 Malicious for DT, XGB and ALL; kernel = Python on every row.", "Normal traffic only: no detection rate."],
    notes: "To run the cycle once more with real captured packets, we captured the client traffic with Wireshark on the Docker bridge lab4_front. CICFlowMeter V4 turned the capture into flows, and our script csv_kernel.py maps each row to the ten kernel features and runs classify_test in the kernel. The capture holds 4,029 packets from about 171 seconds, and CICFlowMeter wrote 625 flows. DT, XGB and ALL classified every row and found no Malicious flow, and the kernel answers equal the Python integer model on every row. The screenshot shows the run with ALL: 625 of 625 rows classified, Malicious 0. This is normal traffic only, as the task sheet allows, so it gives no detection rate." });
  const pipe = [["Wireshark", "bridge lab4_front"], ["CICFlowMeter V4", "packets to flows"], ["csv_kernel.py", "10 kernel features"], ["classify_test", "in the kernel"]];
  pipe.forEach((p, i) => {
    const x = 0.6 + i * 3.15;
    box(s, x, 1.3, 2.65, 1.1, p[0], p[1]);
    if (i < 3) arrow(s, x + 2.72, 1.67, 0.36, 0.36, "arrow pipe " + i);
  });
  stat(s, 0.6, 2.7, 2.85, 1.3, "4,029 packets", "captured in about 171 s", C.text2, C.background2, 24);
  stat(s, 3.62, 2.7, 2.85, 1.3, "625 flows", "from CICFlowMeter", C.text2, C.background2, 24);
  stat(s, 6.64, 2.7, 2.85, 1.3, "0 Malicious", "in DT, XGB and ALL", C.accent6, C.background2, 24);
  stat(s, 9.66, 2.7, 3.04, 1.3, "kernel = Python", "on every row", C.accent1, C.background2, 24);
  img(s, SS("SS_LIVE_3"), 1550, 352, 0.6, 4.2, 12.1, 2.35, "csv_kernel.py run with ALL");
  caption(s, "Run with ALL: classified 625 of 625 rows, Malicious 0. Normal traffic only, so no detection rate.", 0.6, 6.65, 12.1);
}

// ============ 12. Task 3 ============
{
  const s = content("Task 3", "Task 3: web interface", { speaker: J, time: "0:40",
    summary: ["Page like the task sheet sample; Model dropdown and replay field added.", "Listens only on 172.28.0.2:8080.", "Status line of the ALL capture: 335 packets, 8 dropped, 55 classified, 7 malicious, 7 blocks."],
    notes: "Task 3 is the front end. We built the page of the task sheet sample, one file with HTML, CSS and JavaScript, and a small Python server that uses the same session class as the command-line agent. The page has the list of local interfaces, where mgmt0 is hidden, a timespan from 1 to 3600 seconds, a model dropdown with DT, XGB and ALL, which we added, and a field for the number of replayed flows, from 0 to 100. Start and Stop control the capture. The Algorithm Output table shows source and destination address and port, the timestamp and the result, Normal or Malicious. The screenshot is an ALL capture, and the status line reads 335 packets, 8 dropped, 55 classified, 7 malicious and 7 blocks. The server listens only on 172.28.0.2, port 8080, so the client behind the XDP hook cannot reach it." });
  img(s, SS("SS_T3_3"), 1134, 900, 0.6, 1.3, 6.9, 5.2, "Web interface with ALL capture");
  caption(s, "ALL capture: 335 packets, 8 dropped, 55 classified, 7 malicious, 7 blocks", 0.6, 6.6, 6.9, "center");
  bul(s, ["Interface dropdown, mgmt0 hidden", "Timespan 1 to 3600 s", "Model DT, XGB or ALL", "Replay 0 to 100 dataset flows", "Start and Stop", "Table: source and destination IP and port, timestamp, Normal or Malicious", "Listens only on 172.28.0.2:8080"], 7.9, 1.4, 4.8, 5.2, 16, 10);
}

// ============ 13. Task 4 ============
{
  const s = content("Task 4", "Task 4: Nginx, Apache and a pinger in Docker", { speaker: J, time: "0:40",
    summary: ["Networks mgmt 172.28.0.0/24, front 172.28.1.0/24, back 172.28.2.0/24; nginx .10, apache .11, pinger .30, client .20, ids with mgmt0, ext0, int0.", "task4_check.sh: all checks PASSED, ping below 1 ms, 0 % loss."],
    notes: "Task 4 asks for containers for Nginx and Apache and a container that pings both. Our compose file starts these three services and also the IDS gateway and the client that Tasks 2 and 3 need. There are three networks: mgmt, front and back. The IDS container has an interface on each one, named mgmt0, ext0 and int0. Nginx is at 172.28.2.10, Apache at 172.28.2.11 and the pinger at 172.28.2.30 on the back network, and the client is at 172.28.1.20 on the front network. The check script runs from the pinger: it pings both servers by name and by address and sends an HTTP request to each. All checks pass, the ping round trips are below 1 ms and there is 0 % loss." });
  const rows = [
    [hcell("Network"), hcell("Subnet"), hcell("Members")],
    [cell("mgmt"), cell("172.28.0.0/24"), cell("ids .2 (mgmt0)")],
    [cell("front"), cell("172.28.1.0/24"), cell("ids .2 (ext0), client .20")],
    [cell("back"), cell("172.28.2.0/24"), cell("ids .2 (int0), nginx .10, apache .11, pinger .30")],
  ];
  table(s, rows, 0.6, 1.4, 6.6, [1.1, 1.9, 3.6], 0.75);
  stat(s, 0.6, 4.9, 6.6, 1.7, "all checks PASSED", "ping by name and IP, HTTP to nginx and apache; ping below 1 ms, 0 % loss", C.accent6, C.background2, 28);
  img(s, SS("SS_T4_2"), 829, 910, 7.7, 1.3, 5.0, 5.2, "task4_check.sh output");
  caption(s, "docker/task4_check.sh", 7.7, 6.6, 5.0, "center");
}

// ============ 14. Conclusion ============
{
  const meta = { speaker: A + ", " + J, time: "0:40",
    summary: ["Findings: best case works in one XDP program; kernel = model; no false drop on normal traffic; replayed DDoS blocked.", "Limits: payload-size rule from one attack file; ingress only; flows under 8 packets without FIN or RST never classified; no attack tools, so no live detection rate.", "Questions."],
    notes: "To summarize, Aayush: the best case works. One XDP program captures, measures, classifies and filters, and the kernel decides what the trained model decides. Normal traffic caused no false drop, live and in the captured traffic, and all 30 replayed DDoS flows were blocked. Now the limits. The model is essentially a payload-size rule learned from one attack file. XDP sees ingress only, so there are no backward features. Flows with fewer than 8 packets and no FIN or RST are never classified. Justlyn: and because the task sheet forbids attack tools, we have no detection rate on live malicious traffic. Task 1, Task 3 and Task 4 are done, and the compose setup runs everything. Thank you, we are happy to take questions." };
  ensureSection("Conclusion");
  const s = pres.addSlide({ masterName: "CLOSING", sectionTitle: "Conclusion" });
  const title = "Conclusion and limitations";
  s.addText(title, { placeholder: "title" });
  s.addNotes("Speaker: " + meta.speaker + " (about " + meta.time + ").\n\n" + meta.notes);
  SLIDES.push({ title, ...meta });
  s.addText("Questions?", { x: 0.6, y: 5.6, w: 4.0, h: 0.8, fontSize: 34, bold: true, color: C.background1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  s.addText("Aayush Kapoor · Justlyn Kaniyanthara Johnson", { x: 0.6, y: 6.4, w: 4.1, h: 0.6, fontSize: 14, color: C.background2, margin: 0, valign: "top", isTextBox: true });
  s.addText("Findings", { x: 5.5, y: 0.6, w: 7.3, h: 0.45, fontSize: 22, bold: true, color: C.text2, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  bul(s, ["The best case works in one XDP program", "Kernel = model: integer models match the float models, the kernel matches Python", "No false drop on normal traffic, live and captured", "Replayed DDoS flows are blocked, benign flows pass"], 5.5, 1.15, 7.3, 2.0, 16, 8);
  s.addText("Limitations", { x: 5.5, y: 3.2, w: 7.3, h: 0.45, fontSize: 22, bold: true, color: C.accent1, fontFace: THEME.headFontFace, margin: 0, isTextBox: true });
  bul(s, ["The model is essentially a payload-size rule from one attack file", "Ingress only: no backward features", "Flows under 8 packets without FIN or RST are never classified", "No attack tools, so no live detection rate"], 5.5, 3.75, 7.3, 2.3, 16, 8);
}

// ---------- Presentation.md ----------
function writeMd() {
  const secs = (s) => { const [m, sec] = s.time.split(":").map(Number); return m * 60 + sec; };
  const total = SLIDES.reduce((t, s) => t + secs(s), 0);
  const per = {};
  SLIDES.forEach((s) => { const names = s.speaker.split(", "); names.forEach((n) => { per[n] = (per[n] || 0) + secs(s) / names.length; }); });
  const fmt = (t) => Math.floor(t / 60) + ":" + String(Math.round(t % 60)).padStart(2, "0");
  let md = "# Lab 4 Presentation: DDoS Defense with eBPF/XDP (Group 8)\n\n**Security Insider Lab I, Uni Passau, Group 8**\nJustlyn Kaniyanthara Johnson (121024), Aayush Kapoor (120957), presentation 16 December 2026\n\n" +
    "Deck: `G8.Lab4.Presentation.pptx` (" + SLIDES.length + " slides), built by `build_deck.js`. Source: `G8.Report4.pdf`; every number comes from the report. The scripts below are the speaker notes of each slide.\n\n" +
    "Time budget: 10 minutes plus 2 minutes discussion. Planned total " + fmt(total) + ". Aayush Kapoor presents slides 1-2 and 4-10 (about " + fmt(per[A]) + " including half of the conclusion), Justlyn Kaniyanthara Johnson presents slides 3 and 11-13 (about " + fmt(per[J]) + " including half of the conclusion); the conclusion, slide 14, is shared.\n\n" +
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
  console.log("wrote", OUT);
})();
