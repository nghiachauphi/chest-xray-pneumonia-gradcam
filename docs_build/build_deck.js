// Bài trình bày 15 phút – đọc số liệu thật từ ChestXray_GradCAM/outputs
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const fa = require("react-icons/fa");
const SKILL = "C:/Users/Pc/.claude/skills/synced/276e0666-1b56-43e5-b2d0-c580e691ca21_2cf6691d-8c3e-4055-b73b-6f64d996187d/pptx";
const { applyTheme } = require(SKILL + "/scripts/apply_theme.js");
const T = require("./deck_text.js");

const PROJ = "D:/CaoHoc/YTeThongMinh/ChestXray_GradCAM";
const OUT = path.join(PROJ, "outputs"), FIG = path.join(OUT, "figures");
const DEST = process.argv[2] || "D:/CaoHoc/YTeThongMinh/TrinhBay_ChestXray_GradCAM.pptx";
const J = (f) => JSON.parse(fs.readFileSync(path.join(OUT, f), "utf8"));
const M = J("metrics.json"), S = J("data_stats.json");
const MODELS = Object.keys(M);
const EX = Object.fromEntries(MODELS.filter((m) => fs.existsSync(path.join(OUT, `explain_${m}.json`))).map((m) => [m, J(`explain_${m}.json`)]));
const NAMES = { resnet18: "ResNet18", densenet121: "DenseNet121" };
const pct = (x, d = 1) => (100 * x).toFixed(d).replace(".", ",") + "%";
const num = (x, d = 3) => x.toFixed(d).replace(".", ",");
const vn = (n) => n.toLocaleString("de-DE");
const ctx = { M, S, EX, MODELS, NAMES, pct, num, vn };
const BEST = T.best(ctx);

const THEME = {
  name: "Clinical Teal Heat", headFontFace: "Cambria", bodyFontFace: "Calibri",
  colors: { dk1: "1E293B", lt1: "FFFFFF", dk2: "0B3B36", lt2: "EAF4F2", accent1: "0F766E", accent2: "F59E0B",
    accent3: "DC2626", accent4: "64748B", accent5: "5EB8AD", accent6: "334155", hlink: "0F766E", folHlink: "64748B" },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Chẩn đoán viêm phổi trên X-quang ngực có giải thích bằng Grad-CAM";
const C = pres.SchemeColor;
const W = 13.333;

// ---------- layouts ----------
pres.defineSlideMaster({
  title: "TITLE_DARK", background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.7, y: 1.5, w: 7.4, h: 2.4, fontFace: THEME.headFontFace,
      fontSize: 38, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.7, y: 4.1, w: 7.2, h: 1.0, fontSize: 18,
      color: "A7D8D1", valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT", background: { color: C.background1 },
  margin: [0.5, 0.6, 0.6, 0.6],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.3, w: 12.1, h: 0.9, fontFace: THEME.headFontFace,
      fontSize: 34, bold: true, color: C.text2, valign: "middle", margin: 0 }, text: "" } },
    { text: { text: "Chẩn đoán viêm phổi trên X-quang ngực · Grad-CAM", options: { x: 0.6, y: 7.0, w: 7, h: 0.3,
      fontSize: 10, color: C.accent4, margin: 0 } } },
  ],
  slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: C.accent4, align: "right" },
});
pres.defineSlideMaster({
  title: "DARK", background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.3, w: 12.1, h: 0.9, fontFace: THEME.headFontFace,
      fontSize: 34, bold: true, color: C.background1, valign: "middle", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: "A7D8D1", align: "right" },
});

// ---------- helpers ----------
async function icon(name, color = "FFFFFF", size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(fa[name], { color: "#" + color, size: String(size) }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}
function pngDims(file) { const b = fs.readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; }
function img(slide, file, x, y, w, h, name) {
  // đặt ảnh vừa khung (contain), giữ tỉ lệ, căn giữa
  const f = path.join(FIG, file);
  const d = pngDims(f), r = d.w / d.h;
  let ww = w, hh = w / r;
  if (hh > h) { hh = h; ww = h * r; }
  slide.addImage({ path: f, x: x + (w - ww) / 2, y: y + (h - hh) / 2, w: ww, h: hh, objectName: name,
    altText: name });
}
const shadow = () => ({ type: "outer", color: "000000", opacity: 0.12, blur: 6, offset: 2, angle: 90 });
function card(slide, x, y, w, h, name, fill = C.background2) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: fill },
    line: { type: "none" }, objectName: name });
}
async function iconCircle(slide, x, y, d, iconName, name, fill = C.accent1) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { type: "none" }, objectName: name + " circle" });
  const p = d * 0.26;
  slide.addImage({ data: await icon(iconName), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p, objectName: name + " icon", altText: "" });
}
function numCircle(slide, x, y, d, n, name, fill = C.accent1) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { type: "none" }, objectName: name });
  slide.addText(String(n), { x, y, w: d, h: d, align: "center", valign: "middle", fontSize: 18, bold: true,
    color: C.background1, margin: 0, isTextBox: true, objectName: name + " num" });
}
const note = (i) => (typeof T.notes[i] === "function" ? T.notes[i](ctx) : T.notes[i]);
// "A^{k}" / "α_{k}" -> runs có chỉ số trên/dưới
function rich(text, base = {}) {
  const out = []; const re = /(\^\{[^}]+\}|_\{[^}]+\})/g; let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), options: { ...base } });
    out.push({ text: m[0].slice(2, -1), options: { ...base, [m[0][0] === "^" ? "superscript" : "subscript"]: true } });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), options: { ...base } });
  return out;
}
const txt = (slide, t, o) => slide.addText(t, { isTextBox: true, margin: 0, valign: "top", fontSize: 15, color: C.text1, ...o });

(async () => {
  // ===== 1. Tiêu đề =====
  pres.addSection({ title: "Mở đầu" });
  let s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "Mở đầu" });
  s.addText("Chẩn đoán viêm phổi trên X‑quang ngực có giải thích bằng Grad‑CAM", { placeholder: "title" });
  s.addText("Chest X-Ray Pneumonia · Học phần Y tế thông minh", { placeholder: "body" });
  txt(s, [
    { text: "Học viên: ……………………", options: { breakLine: true } },
    { text: "Giảng viên hướng dẫn: ……………………", options: { breakLine: true } },
    { text: "Tháng 11/2026" },
  ], { x: 0.7, y: 5.4, w: 6.5, h: 1.2, fontSize: 14, color: "D5ECE8", paraSpaceAfter: 4, objectName: "Presenter" });
  img(s, `hero_${BEST}.png`, 8.4, 2.3, 4.4, 2.2, "Hero X-ray and Grad-CAM");
  txt(s, "Ảnh gốc  ·  Grad-CAM", { x: 8.4, y: 4.6, w: 4.4, h: 0.3, fontSize: 11, color: "A7D8D1", align: "center", objectName: "Hero caption" });
  s.addNotes(note(0));

  // ===== 2. Bối cảnh =====
  pres.addSection({ title: "Đặt vấn đề" });
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Đặt vấn đề" });
  s.addText("Viêm phổi: gánh nặng lớn, chẩn đoán còn khó", { placeholder: "title" });
  card(s, 0.6, 1.5, 4.4, 5.1, "Stat panel", C.text2);
  txt(s, "740.180", { x: 0.95, y: 1.85, w: 3.8, h: 1.0, fontSize: 60, bold: true, color: C.accent2, fontFace: THEME.headFontFace, objectName: "Stat 1" });
  txt(s, "trẻ dưới 5 tuổi tử vong vì viêm phổi trong năm 2019", { x: 0.95, y: 2.9, w: 3.8, h: 0.7, fontSize: 15, color: C.background1, objectName: "Stat 1 label" });
  txt(s, "14%", { x: 0.95, y: 3.85, w: 3.8, h: 1.0, fontSize: 60, bold: true, color: C.accent2, fontFace: THEME.headFontFace, objectName: "Stat 2" });
  txt(s, "tổng số ca tử vong ở trẻ dưới 5 tuổi", { x: 0.95, y: 4.9, w: 3.8, h: 0.5, fontSize: 15, color: C.background1, objectName: "Stat 2 label" });
  txt(s, "Nguồn: WHO, Pneumonia in children (2022)", { x: 0.95, y: 6.05, w: 3.8, h: 0.3, fontSize: 11, color: "A7D8D1", objectName: "Stat source" });
  const rows2 = [
    ["FaXRay", "X-quang ngực rẻ và phổ biến", "Nhưng kết quả đọc phim phụ thuộc kinh nghiệm, khác nhau giữa các bác sĩ"],
    ["FaUserMd", "Thiếu bác sĩ chẩn đoán hình ảnh", "Tuyến cơ sở cần công cụ sàng lọc nhanh, hỗ trợ ra quyết định"],
    ["FaBrain", "AI chính xác nhưng là \"hộp đen\"", "Bác sĩ cần biết mô hình nhìn vào đâu → giải thích bằng Grad-CAM"],
  ];
  for (let i = 0; i < 3; i++) {
    const y = 1.6 + i * 1.7;
    await iconCircle(s, 5.6, y, 0.9, rows2[i][0], `Reason ${i + 1}`);
    txt(s, rows2[i][1], { x: 6.8, y: y - 0.02, w: 5.9, h: 0.45, fontSize: 20, bold: true, color: C.text2, objectName: `Reason ${i + 1} head` });
    txt(s, rows2[i][2], { x: 6.8, y: y + 0.5, w: 5.9, h: 0.8, fontSize: 15, color: C.accent6, objectName: `Reason ${i + 1} body` });
  }
  s.addNotes(note(1));

  // ===== 3. Tình hình nghiên cứu =====
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Đặt vấn đề" });
  s.addText("Tình hình nghiên cứu và khoảng trống", { placeholder: "title" });
  const tl = [
    ["2016", "CAM", "Zhou và cs.: bản đồ kích hoạt theo lớp"],
    ["2017", "Grad-CAM · CheXNet", "Giải thích mọi CNN; DenseNet121 phát hiện viêm phổi"],
    ["2018", "Kermany (Cell)", "5.856 ảnh trẻ em; học chuyển giao, AUC 0,968"],
    ["2018–21", "Cảnh báo", "Zech: kém khái quát; Adebayo: sanity check; DeGrave: học \"đường tắt\""],
    ["2021–22", "Việt Nam", "VinDr-CXR 18.000 ảnh có chú thích; Pham và cs. trên CheXpert"],
  ];
  s.addShape(pres.shapes.LINE, { x: 1.85, y: 2.15, w: 9.65, h: 0, line: { color: C.accent5, width: 2 }, objectName: "Timeline axis" });
  for (let i = 0; i < tl.length; i++) {
    const cx = 1.85 + i * (9.65 / 4);
    s.addShape(pres.shapes.OVAL, { x: cx - 0.17, y: 1.98, w: 0.34, h: 0.34, fill: { color: i === 3 ? C.accent2 : C.accent1 }, line: { color: C.background1, width: 2 }, objectName: `Node ${i + 1}` });
    txt(s, tl[i][0], { x: cx - 1.2, y: 1.45, w: 2.4, h: 0.4, fontSize: 16, bold: true, align: "center", color: C.accent1, objectName: `Year ${i + 1}` });
    txt(s, tl[i][1], { x: cx - 1.15, y: 2.55, w: 2.3, h: 0.45, fontSize: 16, bold: true, align: "center", color: C.text2, objectName: `Event ${i + 1}` });
    txt(s, tl[i][2], { x: cx - 1.15, y: 3.05, w: 2.3, h: 1.4, fontSize: 13, align: "center", color: C.accent6, objectName: `Event ${i + 1} desc` });
  }
  card(s, 0.6, 4.75, 12.1, 1.9, "Gap card");
  await iconCircle(s, 0.95, 5.2, 1.0, "FaSearch", "Gap", C.accent2);
  txt(s, [
    { text: "Khoảng trống: ", options: { bold: true, color: C.text2 } },
    { text: "nhiều công trình báo cáo độ chính xác > 90% nhưng ít kiểm chứng xem bản đồ giải thích có đáng tin hay không.", options: { breakLine: true } },
    { text: "Chuyên đề: ", options: { bold: true, color: C.text2 } },
    { text: "phân loại + Grad-CAM tự cài đặt + kiểm chứng định lượng (sanity check, deletion test)." },
  ], { x: 2.25, y: 5.05, w: 10.2, h: 1.4, fontSize: 16, valign: "middle", paraSpaceAfter: 6, color: C.accent6, objectName: "Gap text" });
  s.addNotes(note(2));

  // ===== 4. Mục tiêu =====
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Đặt vấn đề" });
  s.addText("Mục tiêu của chuyên đề", { placeholder: "title" });
  const goals = [
    ["Phân loại", "Huấn luyện và so sánh ResNet18, DenseNet121 (học chuyển giao) phân biệt bình thường / viêm phổi"],
    ["Giải thích", "Tự cài đặt Grad-CAM bằng PyTorch hooks; phân tích ca đúng và ca sai"],
    ["Kiểm chứng", "Đo độ tin cậy của lời giải thích: ngẫu nhiên hoá mô hình, xoá vùng Grad-CAM"],
    ["Ứng dụng", "Demo Streamlit: tải ảnh → xác suất viêm phổi + bản đồ nhiệt"],
  ];
  for (let i = 0; i < 4; i++) {
    const x = 0.6 + (i % 2) * 6.15, y = 1.55 + Math.floor(i / 2) * 2.65;
    card(s, x, y, 5.95, 2.4, `Goal ${i + 1} card`);
    numCircle(s, x + 0.35, y + 0.4, 0.75, i + 1, `Goal ${i + 1} badge`);
    txt(s, goals[i][0], { x: x + 1.35, y: y + 0.45, w: 4.3, h: 0.55, fontSize: 22, bold: true, color: C.text2, objectName: `Goal ${i + 1} head` });
    txt(s, goals[i][1], { x: x + 1.35, y: y + 1.05, w: 4.35, h: 1.15, fontSize: 15, color: C.accent6, objectName: `Goal ${i + 1} body` });
  }
  s.addNotes(note(3));

  // ===== 5. Dữ liệu =====
  pres.addSection({ title: "Phương pháp" });
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Phương pháp" });
  s.addText("Dữ liệu: 5.856 ảnh X-quang ngực trẻ em", { placeholder: "title" });
  s.addChart(pres.charts.BAR, [
    { name: "Bình thường", labels: ["Huấn luyện", "Kiểm định", "Kiểm tra"], values: ["train", "val", "test"].map((k) => S[k].NORMAL) },
    { name: "Viêm phổi", labels: ["Huấn luyện", "Kiểm định", "Kiểm tra"], values: ["train", "val", "test"].map((k) => S[k].PNEUMONIA) },
  ], { x: 0.6, y: 1.45, w: 6.0, h: 4.0, barDir: "col", barGrouping: "clustered", chartColors: [HEX.accent4, HEX.accent1],
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 12, dataLabelColor: HEX.dk1, dataLabelFontFace: "+mn-lt",
    dataLabelFormatCode: String.raw`[>=1000]0\.000;0`, valAxisLabelFormatCode: String.raw`[>=1000]0\.000;0`, showLegend: true, legendPos: "t", legendFontSize: 13, legendFontFace: "+mn-lt", catAxisLabelFontSize: 13, catAxisLabelFontFace: "+mn-lt",
    valAxisLabelFontSize: 11, valAxisLabelFontFace: "+mn-lt", catAxisLabelColor: HEX.accent6, valAxisLabelColor: HEX.accent4,
    valGridLine: { color: "E2E8F0", size: 0.5 }, catGridLine: { style: "none" }, showTitle: true, title: "Số ảnh theo tập (sau khi chia lại)",
    titleFontSize: 14, titleColor: HEX.dk2, titleFontFace: "+mn-lt", objectName: "Data distribution chart" });
  txt(s, [
    { text: `Kermany và cs. (Cell, 2018): trẻ 1–5 tuổi, Quảng Châu`, options: { bullet: true, breakLine: true } },
    { text: `Gộp tập huấn luyện + kiểm định gốc (chỉ 16 ảnh), chia lại 90/10 `, options: { bullet: true } },
    { text: `theo bệnh nhân`, options: { bold: true, color: C.accent1, breakLine: true } },
    { text: `Tập kiểm tra gốc ${vn(S.test.NORMAL + S.test.PNEUMONIA)} ảnh giữ nguyên để so sánh với các nghiên cứu khác`, options: { bullet: true } },
  ], { x: 0.6, y: 5.65, w: 6.0, h: 1.25, fontSize: 14, paraSpaceAfter: 3, color: C.accent6, objectName: "Data notes" });
  img(s, "samples.png", 7.0, 1.45, 5.7, 4.3, "Sample images");
  card(s, 7.0, 5.85, 5.7, 1.0, "Leak card");
  txt(s, [{ text: "0 bệnh nhân ", options: { bold: true, color: C.accent1 } }, { text: "xuất hiện ở cả tập huấn luyện và kiểm định → không rò rỉ dữ liệu" }],
    { x: 7.25, y: 5.95, w: 5.25, h: 0.8, fontSize: 14, valign: "middle", color: C.accent6, objectName: "Leak text" });
  s.addNotes(note(4));

  // ===== 6. Phương pháp =====
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Phương pháp" });
  s.addText("Quy trình thực hiện", { placeholder: "title" });
  const steps = [["FaXRay", "Ảnh X-quang", "xám, 256 → 224"], ["FaRandom", "Tăng cường", "cắt, xoay ±10°, độ sáng"],
    ["FaProjectDiagram", "CNN học chuyển giao", "ResNet18 · DenseNet121"], ["FaChartLine", "P(viêm phổi)", "ngưỡng 0,5 / Youden"],
    ["FaEye", "Grad-CAM", "+ kiểm chứng"]];
  for (let i = 0; i < 5; i++) {
    const x = 0.6 + i * 2.48;
    card(s, x, 1.5, 2.16, 2.2, `Step ${i + 1}`, i === 4 ? "FDF0D5" : C.background2);
    await iconCircle(s, x + 0.73, 1.7, 0.7, steps[i][0], `Step ${i + 1}`, i === 4 ? C.accent2 : C.accent1);
    txt(s, steps[i][1], { x: x + 0.1, y: 2.5, w: 1.96, h: 0.5, fontSize: 15, bold: true, align: "center", color: C.text2, objectName: `Step ${i + 1} head` });
    txt(s, steps[i][2], { x: x + 0.1, y: 3.0, w: 1.96, h: 0.6, fontSize: 12, align: "center", color: C.accent6, objectName: `Step ${i + 1} body` });
    if (i < 4) s.addShape(pres.shapes.RIGHT_ARROW,
      { x: x + 2.19, y: 2.45, w: 0.26, h: 0.3, fill: { color: C.accent5 }, line: { type: "none" }, objectName: `Arrow ${i + 1}` });
  }
  const cols6 = [
    ["Mô hình", ["Khởi tạo trọng số ImageNet, tinh chỉnh toàn mạng", "Đầu ra: Dropout 0,3 + Linear 2 lớp", "Không lật ngang ảnh (giữ vị trí tim)"]],
    ["Huấn luyện", ["Entropy chéo có trọng số (bình thường 1,94 · viêm phổi 0,67)", "AdamW 3×10⁻⁴, lịch cosine, dừng sớm theo AUC kiểm định", "CPU 16 luồng, seed 42"]],
    ["Đánh giá", ["AUC (CI 95% bootstrap), độ nhạy, độ đặc hiệu, PPV, NPV, F1", "Ngưỡng Youden chọn trên tập kiểm định", "Grad-CAM: sanity check + deletion test"]],
  ];
  for (let i = 0; i < 3; i++) {
    const x = 0.6 + i * 4.1;
    txt(s, cols6[i][0], { x, y: 4.05, w: 3.8, h: 0.45, fontSize: 19, bold: true, color: C.accent1, objectName: `Col ${i + 1} head` });
    txt(s, cols6[i][1].map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < cols6[i][1].length - 1 } })),
      { x, y: 4.55, w: 3.8, h: 2.2, fontSize: 14, paraSpaceAfter: 5, color: C.accent6, objectName: `Col ${i + 1} body` });
  }
  s.addNotes(note(5));

  // ===== 7. Grad-CAM =====
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Phương pháp" });
  s.addText("Grad-CAM: mô hình nhìn vào đâu?", { placeholder: "title" });
  const gsteps = [
    ["Lấy bản đồ đặc trưng", "A^{k} (7×7×K) của lớp tích chập cuối – forward hook"],
    ["Lan truyền ngược", "gradient ∂y^{c}/∂A^{k} của điểm lớp \"viêm phổi\""],
    ["Trọng số kênh", "α_{k} = trung bình gradient trên toàn bản đồ"],
    ["Tổ hợp + ReLU", "L = ReLU(Σ α_{k}·A^{k}), phóng to 224×224, chồng màu"],
  ];
  for (let i = 0; i < 4; i++) {
    const y = 1.5 + i * 1.3;
    numCircle(s, 0.6, y, 0.65, i + 1, `GC step ${i + 1}`);
    txt(s, gsteps[i][0], { x: 1.5, y: y - 0.03, w: 4.7, h: 0.4, fontSize: 18, bold: true, color: C.text2, objectName: `GC step ${i + 1} head` });
    txt(s, rich(gsteps[i][1]), { x: 1.5, y: y + 0.4, w: 4.7, h: 0.7, fontSize: 14, color: C.accent6, objectName: `GC step ${i + 1} body` });
  }
  card(s, 6.6, 1.5, 6.1, 5.15, "Formula card");
  img(s, `hero_${BEST}.png`, 6.85, 1.7, 5.6, 2.8, "Grad-CAM example");
  txt(s, [
    { text: "α", options: {} }, { text: "k", options: { subscript: true } }, { text: "c", options: { superscript: true } },
    { text: " = (1/Z) Σ", options: {} }, { text: "i,j", options: { subscript: true } }, { text: " ∂y", options: {} }, { text: "c", options: { superscript: true } },
    { text: " / ∂A", options: {} }, { text: "k", options: { superscript: true } }, { text: "ij", options: { subscript: true } },
    { text: "", options: { breakLine: true } },
    { text: "L", options: {} }, { text: "c", options: { superscript: true } }, { text: " = ReLU( Σ", options: {} }, { text: "k", options: { subscript: true } },
    { text: " α", options: {} }, { text: "k", options: { subscript: true } }, { text: "c", options: { superscript: true } }, { text: " A", options: {} }, { text: "k", options: { superscript: true } }, { text: " )", options: {} },
  ], { x: 6.85, y: 4.7, w: 5.6, h: 1.1, fontSize: 20, fontFace: "Cambria", align: "center", color: C.text2, paraSpaceAfter: 6, objectName: "Formulas" });
  txt(s, "Không cần sửa kiến trúc hay huấn luyện lại (Selvaraju và cs., ICCV 2017)", { x: 6.85, y: 5.9, w: 5.6, h: 0.5, fontSize: 13, italic: true, align: "center", color: C.accent4, objectName: "GC caption" });
  s.addNotes(note(6));

  // ===== 8. Kết quả phân loại =====
  pres.addSection({ title: "Kết quả" });
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kết quả" });
  s.addText(T.resultTitle(ctx), { placeholder: "title" });
  const stats = T.headlineStats(ctx);
  for (let i = 0; i < stats.length; i++) {
    const x = 0.6 + i * 3.08;
    card(s, x, 1.45, 2.85, 1.65, `KPI ${i + 1}`, i === 0 ? C.text2 : C.background2);
    txt(s, stats[i][0], { x: x + 0.2, y: 1.55, w: 2.45, h: 0.9, fontSize: 40, bold: true, fontFace: THEME.headFontFace,
      color: i === 0 ? C.accent2 : C.accent1, align: "center", valign: "middle", objectName: `KPI ${i + 1} value` });
    txt(s, stats[i][1], { x: x + 0.2, y: 2.45, w: 2.45, h: 0.5, fontSize: 13, align: "center", color: i === 0 ? C.background1 : C.accent6, objectName: `KPI ${i + 1} label` });
  }
  const hdr = ["Mô hình", "AUC (CI 95%)", "Acc", "Độ nhạy", "Độ đặc hiệu", "F1"].map((t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.accent1 } } }));
  const trows = MODELS.flatMap((m) => [["at_0_5", "0,5"], ["at_youden", "Youden"]].map(([k, lab]) => {
    const r = M[m][k];
    return [`${NAMES[m]} · ${lab === "0,5" ? "ngưỡng 0,5" : "Youden " + num(r.threshold, 2)}`,
      k === "at_0_5" ? `${num(M[m].test_auc)} (${num(M[m].test_auc_ci95[0])}–${num(M[m].test_auc_ci95[1])})` : "như trên",
      pct(r.accuracy), pct(r.sensitivity), pct(r.specificity), num(r.f1)].map((t) => ({ text: t, options: { bold: m === BEST && k === T.headlineKey(ctx) } }));
  }));
  s.addTable([hdr, ...trows], { x: 0.6, y: 3.4, w: 6.9, colW: [2.05, 1.65, 0.75, 0.8, 0.95, 0.7], fontSize: 12, fontFace: "Calibri",
    color: C.text1, border: { type: "solid", pt: 0.5, color: "CBD5E1" }, valign: "middle", rowH: 0.42, objectName: "Results table" });
  img(s, "roc_pr.png", 7.65, 3.3, 5.05, 3.55, "ROC and PR curves");
  s.addNotes(note(7));

  // ===== 9. Ma trận nhầm lẫn =====
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kết quả" });
  s.addText("Ngưỡng quyết định: đánh đổi nhạy – đặc hiệu", { placeholder: "title" });
  img(s, `cm_${BEST}.png`, 0.6, 1.45, 4.0, 3.7, "Confusion matrix 0.5");
  img(s, `cm_${BEST}_youden.png`, 4.75, 1.45, 4.0, 3.7, "Confusion matrix Youden");
  const cmNotes = T.thresholdPoints(ctx);
  card(s, 9.0, 1.45, 3.7, 5.2, "Threshold card");
  txt(s, cmNotes.map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < cmNotes.length - 1 } })),
    { x: 9.25, y: 1.7, w: 3.25, h: 4.8, fontSize: 14, paraSpaceAfter: 8, color: C.accent6, objectName: "Threshold notes" });
  txt(s, T.cmCaption(ctx), { x: 0.6, y: 5.35, w: 8.15, h: 1.3, fontSize: 14, color: C.accent6, objectName: "CM caption" });
  s.addNotes(note(8));

  // ===== 10. Grad-CAM kết quả =====
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kết quả" });
  s.addText("Grad-CAM tập trung vào nhu mô phổi", { placeholder: "title" });
  img(s, `gradcam_showcase_${BEST}.png`, 0.6, 1.4, 8.3, 4.6, "Grad-CAM showcase");
  txt(s, `Hàng trên: ảnh gốc · Hàng dưới: Grad-CAM cho lớp "viêm phổi" (${NAMES[BEST]})`, { x: 0.6, y: 6.15, w: 8.3, h: 0.4, fontSize: 12, italic: true, color: C.accent4, align: "center", objectName: "Showcase caption" });
  const obs = T.camObservations(ctx);
  for (let i = 0; i < obs.length; i++) {
    const y = 1.5 + i * 1.65;
    card(s, 9.2, y, 3.5, 1.45, `Obs ${i + 1}`);
    txt(s, obs[i][0], { x: 9.4, y: y + 0.12, w: 3.1, h: 0.4, fontSize: 16, bold: true, color: C.text2, objectName: `Obs ${i + 1} head` });
    txt(s, obs[i][1], { x: 9.4, y: y + 0.52, w: 3.1, h: 0.85, fontSize: 13, color: C.accent6, objectName: `Obs ${i + 1} body` });
  }
  s.addNotes(note(9));

  // ===== 11. Ca sai =====
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kết quả" });
  s.addText("Phân tích ca sai: Grad-CAM giúp phát hiện điều gì?", { placeholder: "title" });
  img(s, `errors_${BEST}.png`, 0.6, 1.4, 12.1, 3.5, "False positive and false negative cases");
  const err = T.errorCards(ctx);
  for (let i = 0; i < 2; i++) {
    const x = 0.6 + i * 6.15;
    card(s, x, 5.1, 5.95, 1.6, `Err card ${i + 1}`, i === 0 ? "FDF0D5" : C.background2);
    txt(s, err[i][0], { x: x + 0.25, y: 5.2, w: 5.5, h: 0.4, fontSize: 16, bold: true, color: C.text2, objectName: `Err ${i + 1} head` });
    txt(s, err[i][1], { x: x + 0.25, y: 5.62, w: 5.5, h: 1.0, fontSize: 13, color: C.accent6, objectName: `Err ${i + 1} body` });
  }
  s.addNotes(note(10));

  // ===== 12. Kiểm chứng lời giải thích =====
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kết quả" });
  s.addText("Lời giải thích có đáng tin không?", { placeholder: "title" });
  const D = EX[BEST].deletion, fr = Object.keys(D);
  txt(s, "Sanity check: ngẫu nhiên hoá dần trọng số (lớp cuối → toàn bộ)", { x: 0.6, y: 1.4, w: 8.4, h: 0.4, fontSize: 16, bold: true, color: C.text2, objectName: "Sanity head" });
  img(s, `sanity_${BEST}.png`, 0.6, 1.85, 8.4, 1.5, "Sanity check strip");
  card(s, 9.3, 1.4, 3.4, 2.0, "Sanity card", C.text2);
  txt(s, T.sanityValue(ctx), { x: 9.45, y: 1.5, w: 3.1, h: 0.8, fontSize: 30, bold: true, fontFace: THEME.headFontFace, color: C.accent2, align: "center", valign: "middle", objectName: "Sanity value" });
  txt(s, "tương quan Spearman với bản đồ gốc → bản đồ phụ thuộc mô hình: vượt sanity check", { x: 9.5, y: 2.3, w: 3.0, h: 1.0, fontSize: 13, color: C.background1, align: "center", objectName: "Sanity label" });
  s.addChart(pres.charts.BAR, [
    { name: "Che vùng Grad-CAM cao nhất", labels: fr.map((f) => "Che " + f), values: fr.map((f) => +D[f].drop_gradcam.toFixed(3)) },
    { name: "Che điểm ảnh ngẫu nhiên", labels: fr.map((f) => "Che " + f), values: fr.map((f) => +D[f].drop_random.toFixed(3)) },
  ], { x: 0.6, y: 3.6, w: 7.3, h: 3.25, barDir: "col", barGrouping: "clustered", chartColors: [HEX.accent2, HEX.accent4],
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 12, dataLabelFormatCode: "0.00", dataLabelColor: HEX.dk1, dataLabelFontFace: "+mn-lt",
    showLegend: true, legendPos: "r", legendFontSize: 12, legendFontFace: "+mn-lt", catAxisLabelFontSize: 13, catAxisLabelFontFace: "+mn-lt",
    valAxisLabelFontSize: 11, valAxisLabelFontFace: "+mn-lt", catAxisLabelColor: HEX.accent6, valAxisLabelColor: HEX.accent4, valAxisLabelFormatCode: "0.00",
    valGridLine: { color: "E2E8F0", size: 0.5 }, catGridLine: { style: "none" }, showTitle: true, title: "Deletion test: mức giảm P(viêm phổi)",
    titleFontSize: 14, titleColor: HEX.dk2, titleFontFace: "+mn-lt", objectName: "Deletion chart" });
  card(s, 8.2, 3.75, 4.5, 3.0, "Deletion card");
  txt(s, T.deletionCaption(ctx), { x: 8.45, y: 3.95, w: 4.0, h: 2.6, fontSize: 14, color: C.accent6, valign: "middle", objectName: "Deletion caption" });
  s.addNotes(note(11));

  // ===== 13. Kết luận =====
  pres.addSection({ title: "Kết luận" });
  s = pres.addSlide({ masterName: "DARK", sectionTitle: "Kết luận" });
  s.addText("Kết luận và hướng phát triển", { placeholder: "title" });
  const concl = T.conclusion(ctx);
  const icons13 = ["FaCheckCircle", "FaExclamationTriangle", "FaFlask"];
  for (let i = 0; i < 3; i++) {
    const x = 0.6 + i * 4.1;
    card(s, x, 1.5, 3.85, 4.9, `Concl ${i + 1}`, "124A44");
    await iconCircle(s, x + 0.3, 1.75, 0.75, icons13[i], `Concl ${i + 1}`, i === 1 ? C.accent2 : C.accent1);
    txt(s, concl[i][0], { x: x + 1.2, y: 1.85, w: 2.5, h: 0.55, fontSize: 20, bold: true, color: C.background1, valign: "middle", objectName: `Concl ${i + 1} head` });
    txt(s, concl[i][1].map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < concl[i][1].length - 1 } })),
      { x: x + 0.3, y: 2.75, w: 3.3, h: 3.5, fontSize: 15, paraSpaceAfter: 8, color: "D5ECE8", objectName: `Concl ${i + 1} body` });
  }
  s.addNotes(note(12));

  // ===== 14. Cảm ơn =====
  s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "Kết luận" });
  s.addText("Cảm ơn thầy cô và các bạn đã lắng nghe", { placeholder: "title" });
  s.addText("Hỏi & đáp", { placeholder: "body" });
  txt(s, [
    { text: "Demo:  streamlit run app.py", options: { bold: true, color: C.accent2, breakLine: true } },
    { text: "Tài liệu chính: Kermany và cs., Cell 2018 · Selvaraju và cs., ICCV 2017 · Adebayo và cs., NeurIPS 2018 · Rajpurkar và cs., CheXNet 2017" },
  ], { x: 0.7, y: 5.4, w: 7.2, h: 1.3, fontSize: 13, color: "D5ECE8", paraSpaceAfter: 6, objectName: "Closing refs" });
  img(s, `hero_${BEST}.png`, 8.4, 2.3, 4.4, 2.2, "Closing image");
  s.addNotes(note(13));

  await pres.writeFile({ fileName: DEST });
  await applyTheme(DEST, THEME);
  console.log("Wrote", DEST);
})();
