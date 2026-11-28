// Tạo quyển báo cáo Word từ kết quả thật trong ChestXray_GradCAM/outputs
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, AlignmentType,
  HeadingLevel, WidthType, BorderStyle, ShadingType, LevelFormat, PageBreak, Footer, PageNumber,
  TableOfContents, TabStopType, VerticalAlign, Math: OMath, MathRun, MathFraction, MathSum,
  MathSubSuperScript, MathSubScript, MathSuperScript,
} = require("docx");

const PROJ = "D:/CaoHoc/YTeThongMinh/ChestXray_GradCAM";
const OUT = path.join(PROJ, "outputs");
const FIG = path.join(OUT, "figures");
const DEST = process.argv[2] || "D:/CaoHoc/YTeThongMinh/BaoCao_ChestXray_GradCAM.docx";
const R = require("./report_text.js"); // nội dung phụ thuộc kết quả

const J = (f) => JSON.parse(fs.readFileSync(path.join(OUT, f), "utf8"));
const M = J("metrics.json");
const S = J("data_stats.json");
const MODELS = Object.keys(M);
const EX = Object.fromEntries(MODELS.filter((m) => fs.existsSync(path.join(OUT, `explain_${m}.json`)))
  .map((m) => [m, J(`explain_${m}.json`)]));
const H = Object.fromEntries(MODELS.map((m) => [m, J(`history_${m}.json`)]));

// ---------- định dạng ----------
const FONT = "Times New Roman";
const BODY = 26; // 13pt
const CONTENT_W = 9071; // A4 - lề trái 3cm - lề phải 2cm
const pct = (x, d = 1) => (100 * x).toFixed(d).replace(".", ",") + "%";
const num = (x, d = 3) => x.toFixed(d).replace(".", ",");
const vn = (n) => n.toLocaleString("de-DE"); // 4.708

function runs(text, base = {}) {
  // **đậm**, *nghiêng* trong chuỗi
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\^\{[^}]+\}|_\{[^}]+\})/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("^{")) out.push(new TextRun({ text: t.slice(2, -1), superScript: true, ...base }));
    else if (t.startsWith("_{")) out.push(new TextRun({ text: t.slice(2, -1), subScript: true, ...base }));
    else if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), italics: true, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}
const P = (text, opt = {}) => new Paragraph({
  children: runs(text), alignment: AlignmentType.JUSTIFIED,
  indent: opt.noIndent ? undefined : { firstLine: 567 }, spacing: { after: 100 }, ...opt.p,
});
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)], pageBreakBefore: true });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const B = (t, lvl = 0) => new Paragraph({ numbering: { reference: "bullets", level: lvl }, children: runs(t),
  alignment: AlignmentType.JUSTIFIED, spacing: { after: 60 } });
const N = (t, ref = "nums") => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t),
  alignment: AlignmentType.JUSTIFIED, spacing: { after: 60 } });

function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), data: b };
}
function IMG(file, widthIn, caption) {
  const f = path.join(FIG, file);
  const { w, h, data } = pngSize(f);
  const W = widthIn * 96, Hh = W * h / w;
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
      children: [new ImageRun({ type: "png", data, transformation: { width: W, height: Hh },
        altText: { title: caption, description: caption, name: file } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
      children: runs(caption, { italics: true, size: 24 }) }),
  ];
}
const CAPT = (t) => new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 80 },
  children: runs(t, { italics: true, size: 24 }) });

const border = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
const borders = { top: border, bottom: border, left: border, right: border };
function TABLE(header, rows, widths, opt = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const nRows = rows.length;
  const cell = (t, i, head, last) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    shading: head ? { fill: "D9E8E6", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ keepNext: !last, keepLines: true, alignment: (i === 0 && !opt.centerAll) ? AlignmentType.LEFT : AlignmentType.CENTER,
      children: runs(String(t), { size: 22, bold: head || undefined }) })],
  });
  return new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: widths, alignment: AlignmentType.CENTER,
    rows: [new TableRow({ tableHeader: true, cantSplit: true, children: header.map((t, i) => cell(t, i, true, false)) }),
      ...rows.map((r, k) => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, i, false, k === nRows - 1)) }))],
  });
}

// ---------- sơ đồ quy trình (bảng) ----------
function PIPE() {
  const steps = [["Ảnh X-quang ngực", "E2E8F0"], ["Tiền xử lý: resize 224, chuẩn hoá, tăng cường", "CCFBF1"],
    ["CNN học chuyển giao ResNet18 / DenseNet121", "99F6E4"], ["Softmax: P(viêm phổi) + ngưỡng", "5EEAD4"],
    ["Grad-CAM: bản đồ nhiệt", "FDE68A"], ["Kiểm chứng: sanity check, deletion test", "FCD34D"]];
  const BW = 1300, AW = 254, none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const bx = { style: BorderStyle.SINGLE, size: 6, color: "334155" };
  const cells = [], widths = [];
  steps.forEach(([t, fill], i) => {
    widths.push(BW);
    cells.push(new TableCell({ width: { size: BW, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
      borders: { top: bx, bottom: bx, left: bx, right: bx }, shading: { fill, type: ShadingType.CLEAR, color: "auto" },
      margins: { top: 100, bottom: 100, left: 60, right: 60 },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 240 }, children: [new TextRun({ text: t, size: 19 })] })] }));
    if (i < steps.length - 1) {
      widths.push(AW);
      cells.push(new TableCell({ width: { size: AW, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
        borders: { top: none, bottom: none, left: none, right: none },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "►", size: 20, color: "334155" })] })] }));
    }
  });
  return [
    new Table({ width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths,
      alignment: AlignmentType.CENTER, rows: [new TableRow({ height: { value: 1300, rule: "atLeast" }, children: cells })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 200 },
      children: runs("Hình 2.1. Quy trình nghiên cứu tổng thể", { italics: true, size: 24 }) }),
  ];
}

// ---------- công thức ----------
const mr = (t) => new MathRun(t);
const sss = (b, sub, sup) => new MathSubSuperScript({ children: [mr(b)], subScript: [mr(sub)], superScript: [mr(sup)] });
function EQ(mathChildren, no) {
  return new Paragraph({
    tabStops: [{ type: TabStopType.CENTER, position: CONTENT_W / 2 }, { type: TabStopType.RIGHT, position: CONTENT_W }],
    spacing: { before: 120, after: 120 },
    children: [new TextRun("\t"), new OMath({ children: mathChildren }), new TextRun(`\t(${no})`)],
  });
}
const EQ_ALPHA = () => EQ([
  sss("α", "k", "c"), mr(" = "),
  new MathFraction({ numerator: [mr("1")], denominator: [mr("Z")] }),
  new MathSum({ children: [new MathSum({ children: [new MathFraction({
    numerator: [mr("∂"), new MathSuperScript({ children: [mr("y")], superScript: [mr("c")] })],
    denominator: [mr("∂"), sss("A", "ij", "k")] })], subScript: [mr("j")] })], subScript: [mr("i")] }),
], "2.3");
const EQ_CAM = () => EQ([
  sss("L", "Grad-CAM", "c"), mr(" = ReLU"), mr("("),
  new MathSum({ children: [sss("α", "k", "c"), new MathSuperScript({ children: [mr("A")], superScript: [mr("k")] })],
    subScript: [mr("k")] }), mr(")"),
], "2.4");
const EQ_CE = () => EQ([
  mr("ℒ = −"), new MathFraction({ numerator: [mr("1")], denominator: [mr("N")] }),
  new MathSum({ children: [new MathSubScript({ children: [mr("w")], subScript: [new MathSubScript({ children: [mr("y")], subScript: [mr("n")] })] }),
    mr(" log "), new MathSubScript({ children: [mr("p")], subScript: [mr("n,"), new MathSubScript({ children: [mr("y")], subScript: [mr("n")] })] })],
    subScript: [mr("n=1")], superScript: [mr("N")] }),
  mr(",   "), new MathSubScript({ children: [mr("w")], subScript: [mr("c")] }), mr(" = "),
  new MathFraction({ numerator: [mr("N")], denominator: [mr("C·"), new MathSubScript({ children: [mr("N")], subScript: [mr("c")] })] }),
], "2.1");
const EQ_J = () => EQ([mr("J = Sensitivity + Specificity − 1,   "),
  new MathSuperScript({ children: [mr("t")], superScript: [mr("*")] }), mr(" = arg max J(t)")], "2.2");

// ---------- dữ liệu cho bảng ----------
const NAMES = { resnet18: "ResNet18", densenet121: "DenseNet121", efficientnet_b0: "EfficientNet-B0" };
const PARAMS = { resnet18: "11,2 triệu", densenet121: "7,0 triệu", efficientnet_b0: "4,0 triệu" };
const ctx = { M, S, EX, H, MODELS, NAMES, pct, num, vn };

// ---------- trang bìa ----------
const C = (t, size, opt = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: opt.after ?? 80, before: opt.before ?? 0 },
  children: [new TextRun({ text: t, size, bold: opt.bold, italics: opt.italics, font: FONT, color: opt.color })] });
const cover = [
  C("BỘ GIÁO DỤC VÀ ĐÀO TẠO", 26, { bold: true }),
  C("TRƯỜNG ĐẠI HỌC ……………………………", 26, { bold: true }),
  C("KHOA ……………………………", 26, { bold: true, after: 1400 }),
  C("BÁO CÁO CHUYÊN ĐỀ", 32, { bold: true, after: 120 }),
  C("Học phần: Y tế thông minh", 28, { after: 900 }),
  C("CHẨN ĐOÁN VIÊM PHỔI TRÊN X-QUANG NGỰC", 36, { bold: true, color: "0F4C46", after: 60 }),
  C("CÓ GIẢI THÍCH BẰNG GRAD-CAM", 36, { bold: true, color: "0F4C46", after: 200 }),
  C("(Chest X-Ray Pneumonia Classification with Grad-CAM Explanations)", 26, { italics: true, after: 1600 }),
  new Paragraph({ indent: { left: 2600 }, spacing: { after: 100 }, children: [new TextRun({ text: "Học viên thực hiện:  ……………………………", size: 26 })] }),
  new Paragraph({ indent: { left: 2600 }, spacing: { after: 100 }, children: [new TextRun({ text: "Mã số học viên:        ……………………………", size: 26 })] }),
  new Paragraph({ indent: { left: 2600 }, spacing: { after: 100 }, children: [new TextRun({ text: "Lớp:                         Cao học ……………", size: 26 })] }),
  new Paragraph({ indent: { left: 2600 }, spacing: { after: 1800 }, children: [new TextRun({ text: "Giảng viên hướng dẫn: ……………………………", size: 26 })] }),
  C("……………, tháng 11 năm 2026", 26, { italics: true }),
];

// ---------- danh mục viết tắt ----------
const abbr = [
  ["AI", "Artificial Intelligence – Trí tuệ nhân tạo"],
  ["AUC", "Area Under the ROC Curve – Diện tích dưới đường cong ROC"],
  ["CAM", "Class Activation Mapping – Bản đồ kích hoạt theo lớp"],
  ["CNN", "Convolutional Neural Network – Mạng nơ-ron tích chập"],
  ["FN / FP", "False Negative / False Positive – Âm tính giả / Dương tính giả"],
  ["Grad-CAM", "Gradient-weighted Class Activation Mapping"],
  ["NPV / PPV", "Negative / Positive Predictive Value – Giá trị dự báo âm / dương"],
  ["ROC", "Receiver Operating Characteristic"],
  ["TN / TP", "True Negative / True Positive – Âm tính thật / Dương tính thật"],
  ["XAI", "Explainable AI – Trí tuệ nhân tạo có thể giải thích"],
];

// ---------- CHƯƠNG 1 ----------
const ch1 = [
  H1("1. ĐẶT VẤN ĐỀ"),
  H2("1.1. Giới thiệu"),
  H3("1.1.1. Bối cảnh"),
  P("Viêm phổi là tình trạng nhiễm trùng cấp tính của nhu mô phổi do vi khuẩn, virus hoặc nấm, trong đó các phế nang bị lấp đầy bởi dịch và mủ, làm giảm khả năng trao đổi khí. Theo Tổ chức Y tế Thế giới (WHO), viêm phổi là nguyên nhân gây tử vong do nhiễm trùng hàng đầu ở trẻ em; năm 2019 có khoảng 740.180 trẻ dưới 5 tuổi tử vong vì viêm phổi, chiếm 14% tổng số ca tử vong ở nhóm tuổi này [1]. Phần lớn các ca tử vong xảy ra ở các nước thu nhập thấp và trung bình – nơi nguồn lực chẩn đoán hình ảnh còn hạn chế."),
  P("X-quang ngực thẳng là phương tiện chẩn đoán hình ảnh được sử dụng rộng rãi nhất để xác định viêm phổi nhờ chi phí thấp, nhanh và sẵn có ở hầu hết cơ sở y tế. Tuy nhiên, việc đọc phim phụ thuộc nhiều vào kinh nghiệm của bác sĩ chẩn đoán hình ảnh, có độ biến thiên đáng kể giữa các người đọc, và ở tuyến cơ sở thường thiếu bác sĩ chuyên khoa. Đây là động lực để ứng dụng trí tuệ nhân tạo (AI) – đặc biệt là học sâu – nhằm hỗ trợ sàng lọc và chẩn đoán tự động."),
  H3("1.1.2. Tình hình nghiên cứu ngoài nước"),
  P("Mạng nơ-ron tích chập (CNN) đã tạo ra bước ngoặt trong phân tích ảnh y khoa. Wang và cộng sự công bố bộ dữ liệu ChestX-ray8/14 gồm hơn 100.000 ảnh X-quang ngực với 14 nhãn bệnh được trích xuất tự động từ báo cáo [2]. Trên bộ dữ liệu này, Rajpurkar và cộng sự đề xuất CheXNet – mạng DenseNet 121 lớp – cho kết quả phát hiện viêm phổi với chỉ số F1 vượt mức trung bình của bốn bác sĩ chẩn đoán hình ảnh tham gia đối chứng [3]. Irvin và cộng sự tiếp tục công bố CheXpert với 224.316 ảnh và cơ chế gán nhãn có tính đến độ không chắc chắn [4]."),
  P("Đối với bài toán viêm phổi ở trẻ em, Kermany và cộng sự (tạp chí *Cell*, 2018) công bố bộ dữ liệu 5.856 ảnh X-quang ngực của trẻ 1–5 tuổi và chứng minh rằng học chuyển giao (transfer learning) từ ImageNet cho phép phân biệt viêm phổi với bình thường đạt độ chính xác 92,8%, độ nhạy 93,2%, độ đặc hiệu 90,1% và AUC 0,968 [5]. Bộ dữ liệu này nhanh chóng trở thành chuẩn so sánh; nhiều nghiên cứu sau đó dùng các kiến trúc ResNet, DenseNet, VGG, Inception… với học chuyển giao và báo cáo độ chính xác cao hơn, ví dụ Rahman và cộng sự đạt khoảng 98% khi phân loại bình thường/viêm phổi bằng DenseNet201 [6]."),
  P("Song song với độ chính xác, cộng đồng nghiên cứu ngày càng quan tâm tới **tính minh bạch** của mô hình. Zech và cộng sự cho thấy mô hình phát hiện viêm phổi suy giảm hiệu năng khi áp dụng sang bệnh viện khác, và CNN có thể nhận ra bệnh viện nguồn của ảnh – tức là mô hình có thể học các yếu tố gây nhiễu thay vì tổn thương thực sự [7]. DeGrave và cộng sự (2021) chỉ ra các mô hình phát hiện COVID-19 trên X-quang đã \"chọn đường tắt thay vì tín hiệu\" (shortcut learning), dựa vào chữ đánh dấu, vị trí bệnh nhân hay viền ảnh [8]. Những phát hiện này thúc đẩy lĩnh vực **AI có thể giải thích (XAI)**."),
  P("Trong nhóm phương pháp XAI cho CNN, Zhou và cộng sự đề xuất CAM (Class Activation Mapping) [9], nhưng CAM đòi hỏi kiến trúc có lớp global average pooling ngay trước lớp phân loại. Selvaraju và cộng sự (ICCV 2017) tổng quát hoá thành **Grad-CAM**, dùng gradient của điểm lớp đối với bản đồ đặc trưng của lớp tích chập cuối, áp dụng được cho mọi CNN mà không cần sửa kiến trúc hay huấn luyện lại [10]; Grad-CAM++ cải tiến thêm khả năng định vị nhiều đối tượng [11]. Tuy nhiên, Adebayo và cộng sự cảnh báo rằng một số bản đồ saliency gần như không thay đổi khi ngẫu nhiên hoá trọng số mô hình, và đề xuất các phép *sanity check* [12]; Saporta và cộng sự (2022) đánh giá có hệ thống các phương pháp saliency trên X-quang ngực và kết luận chúng vẫn kém chuyên gia trong định vị tổn thương, trong đó Grad-CAM là phương pháp tốt nhất trong nhóm được so sánh [13]. Vì vậy, lời giải thích cần được **kiểm chứng định lượng** chứ không chỉ quan sát bằng mắt."),
  H3("1.1.3. Tình hình nghiên cứu trong nước"),
  P("Tại Việt Nam, chuyển đổi số y tế được thúc đẩy mạnh mẽ, tiêu biểu là Chương trình chuyển đổi số y tế theo Quyết định 5316/QĐ-BYT năm 2020 của Bộ Y tế, trong đó ứng dụng AI hỗ trợ chẩn đoán là một định hướng trọng tâm. Về học thuật, nhóm nghiên cứu Việt Nam đã công bố bộ dữ liệu VinDr-CXR gồm 18.000 ảnh X-quang ngực thu thập tại hai bệnh viện lớn, được 17 bác sĩ chẩn đoán hình ảnh chú thích vị trí tổn thương [14]. Pham và cộng sự đề xuất phương pháp khai thác quan hệ phân cấp giữa các bệnh và nhãn không chắc chắn, đạt kết quả hàng đầu trên CheXpert [15]. Các hệ thống hỗ trợ đọc phim X-quang dựa trên AI cũng đã bắt đầu được thử nghiệm tại một số bệnh viện. Tuy nhiên, phần lớn công trình tập trung vào độ chính xác, còn ít nghiên cứu đánh giá có hệ thống tính đúng đắn của lời giải thích – khoảng trống mà chuyên đề này hướng tới."),
  H2("1.2. Mục tiêu"),
  P("**Mục tiêu tổng quát:** xây dựng một hệ thống phân loại ảnh X-quang ngực thành *bình thường* hoặc *viêm phổi* bằng học sâu, có khả năng giải thích quyết định thông qua bản đồ nhiệt Grad-CAM, và đánh giá được mức độ tin cậy của lời giải thích.", { noIndent: true }),
  P("**Mục tiêu cụ thể:**", { noIndent: true }),
  N("Huấn luyện và so sánh hai kiến trúc CNN học chuyển giao (ResNet18 và DenseNet121) trên bộ dữ liệu Kermany, đánh giá trên tập kiểm tra độc lập bằng AUC, độ nhạy, độ đặc hiệu, PPV, NPV và F1, có khoảng tin cậy 95%."),
  N("Tự cài đặt thuật toán Grad-CAM bằng PyTorch hooks để trực quan hoá vùng ảnh quyết định, phân tích các ca đúng và sai (TP, TN, FP, FN)."),
  N("Kiểm chứng định lượng lời giải thích bằng phép thử ngẫu nhiên hoá mô hình (sanity check) và phép thử xoá vùng (deletion test)."),
  N("Xây dựng ứng dụng minh hoạ cho phép tải ảnh lên và nhận kết quả dự đoán kèm bản đồ nhiệt."),
  H2("1.3. Nội dung"),
  P("Chuyên đề gồm các nội dung chính sau:", { noIndent: true }),
  B("Tổng quan tài liệu về chẩn đoán viêm phổi bằng học sâu và các phương pháp giải thích mô hình (CAM, Grad-CAM, sanity check)."),
  B("Chuẩn bị dữ liệu: chia lại tập huấn luyện/kiểm định theo bệnh nhân để tránh rò rỉ dữ liệu, tiền xử lý và tăng cường dữ liệu."),
  B("Thiết kế và huấn luyện mô hình; xử lý mất cân bằng lớp bằng hàm mất mát có trọng số; chọn ngưỡng quyết định."),
  B("Cài đặt Grad-CAM, sinh bản đồ nhiệt và đánh giá định tính, định lượng."),
  B("Phân tích kết quả, so sánh với các công trình đã công bố, thảo luận hạn chế và đề xuất hướng phát triển."),
  H2("1.4. Ý nghĩa"),
  P("**Về mặt học thuật**, chuyên đề cung cấp một quy trình hoàn chỉnh và tái lập được (mã nguồn mở, cố định hạt ngẫu nhiên) cho bài toán phân loại ảnh y khoa có giải thích, từ chuẩn bị dữ liệu đúng phương pháp (chia theo bệnh nhân), huấn luyện, đánh giá thống kê (bootstrap) tới kiểm chứng lời giải thích. Việc không chỉ trình bày bản đồ nhiệt mà còn kiểm tra chúng bằng sanity check và deletion test giúp làm rõ giới hạn của Grad-CAM – một vấn đề đang được tranh luận trong cộng đồng XAI y khoa."),
  P("**Về mặt thực tiễn**, mô hình có giải thích có thể đóng vai trò công cụ \"ý kiến thứ hai\" giúp bác sĩ, đặc biệt ở tuyến cơ sở, sàng lọc nhanh phim X-quang nghi viêm phổi và kiểm tra xem mô hình có tập trung đúng vào nhu mô phổi hay không, qua đó tăng mức độ tin tưởng và an toàn khi đưa AI vào thực hành lâm sàng."),
];

// ---------- CHƯƠNG 2 ----------
const best = R.bestModel(ctx);
const ch2 = [
  H1("2. PHƯƠNG PHÁP NGHIÊN CỨU"),
  P("Chuyên đề kết hợp phương pháp nghiên cứu tài liệu với phương pháp thực nghiệm định lượng. Quy trình tổng thể được trình bày trong Hình 2.1."),
  ...PIPE(),
  H2("2.1. Phương pháp thu thập và tổng hợp tài liệu"),
  P("Tài liệu được tìm kiếm trên PubMed, IEEE Xplore, arXiv và Google Scholar với các từ khoá: *pneumonia chest X-ray deep learning*, *Grad-CAM*, *explainable AI medical imaging*, *saliency map sanity check*, *shortcut learning radiograph*. Ưu tiên các công trình gốc được trích dẫn nhiều (Kermany 2018, CheXNet 2017, Grad-CAM 2017), các nghiên cứu phản biện về tính khái quát và tính giải thích (Zech 2018, Adebayo 2018, DeGrave 2021, Saporta 2022) và các công trình của tác giả Việt Nam. Tài liệu được tổng hợp theo ba nhóm: (i) dữ liệu và mô hình phân loại, (ii) phương pháp giải thích, (iii) đánh giá độ tin cậy của lời giải thích."),
  H2("2.2. Dữ liệu"),
  P(`Sử dụng bộ dữ liệu *Chest X-Ray Images (Pneumonia)* của Kermany và cộng sự [5], gồm 5.856 ảnh X-quang ngực thẳng (tư thế trước–sau) của trẻ em 1–5 tuổi tại Trung tâm Y tế Phụ nữ và Trẻ em Quảng Châu (Trung Quốc). Ảnh được sàng lọc chất lượng, gán nhãn bởi hai bác sĩ chuyên khoa và tập đánh giá được bác sĩ thứ ba kiểm tra lại. Nhãn gồm *NORMAL* và *PNEUMONIA* (trong đó phân biệt viêm phổi do vi khuẩn và do virus qua tên tệp).`),
  P(`Bản phân phối gốc chỉ có 16 ảnh trong tập kiểm định – quá ít để chọn mô hình tin cậy. Vì vậy, tập huấn luyện và kiểm định gốc được gộp lại (5.232 ảnh) và chia lại theo tỉ lệ 90/10 bằng **StratifiedGroupKFold**: phân tầng theo nhãn để giữ tỉ lệ lớp, đồng thời **nhóm theo mã bệnh nhân** (suy ra từ tên tệp, ví dụ *person1234*) để mọi ảnh của một bệnh nhân chỉ nằm ở một tập, tránh rò rỉ dữ liệu làm kết quả kiểm định lạc quan giả tạo. Tập kiểm tra gốc (624 ảnh) được giữ nguyên để có thể so sánh với các công trình khác. Phân bố cuối cùng được trình bày trong Bảng 2.1 và Hình 2.3.`),
  CAPT("Bảng 2.1. Phân bố dữ liệu sau khi chia lại"),
  TABLE(["Tập", "Bình thường", "Viêm phổi", "Tổng", "Số bệnh nhân"],
    ["train", "val", "test"].map((s, i) => [["Huấn luyện", "Kiểm định", "Kiểm tra"][i], vn(S[s].NORMAL), vn(S[s].PNEUMONIA),
      vn(S[s].NORMAL + S[s].PNEUMONIA), vn(S.patients[s])]), [2271, 1700, 1700, 1700, 1700]),
  new Paragraph({ spacing: { after: 120 }, children: [] }),
  P(`Dữ liệu mất cân bằng: ở tập huấn luyện, số ảnh viêm phổi gấp khoảng ${(S.train.PNEUMONIA / S.train.NORMAL).toFixed(1).replace(".", ",")} lần ảnh bình thường. Tập kiểm tra có ${vn(S.test.PNEUMONIA)} ảnh viêm phổi (${vn(S.pneumonia_subtypes_test.bacteria)} do vi khuẩn, ${vn(S.pneumonia_subtypes_test.virus)} do virus) và ${vn(S.test.NORMAL)} ảnh bình thường.`),
  ...IMG("samples.png", 5.2, "Hình 2.2. Ảnh mẫu trong bộ dữ liệu: bình thường, viêm phổi do vi khuẩn và do virus"),
  ...IMG("distribution.png", 4.8, "Hình 2.3. Phân bố số ảnh theo lớp ở ba tập dữ liệu"),
  H2("2.3. Tiền xử lý và tăng cường dữ liệu"),
  B("Chuyển ảnh về thang xám, thay đổi kích thước về 256×256 và lưu sẵn để giảm thời gian đọc ảnh gốc (kích thước gốc khoảng 1.000–2.000 điểm ảnh)."),
  B("Đưa vào mạng ở kích thước 224×224, nhân bản thành 3 kênh và chuẩn hoá theo trung bình, độ lệch chuẩn của ImageNet để tương thích với trọng số tiền huấn luyện."),
  B("Tăng cường dữ liệu khi huấn luyện: cắt ngẫu nhiên (RandomResizedCrop, tỉ lệ 0,8–1,0), xoay ±10°, tịnh tiến ±5%, thay đổi độ sáng và độ tương phản ±20%. **Không lật ngang** vì tim nằm bên trái là đặc điểm giải phẫu; lật ảnh tạo ra hình ảnh phi thực tế (đảo phủ tạng)."),
  H2("2.4. Mô hình phân loại"),
  P("Áp dụng học chuyển giao với hai kiến trúc CNN khởi tạo từ trọng số ImageNet:"),
  B("**ResNet18** [16]: 18 lớp với các kết nối tắt (residual connection) giúp huấn luyện mạng sâu ổn định; khoảng 11,2 triệu tham số, nhẹ và nhanh, phù hợp chạy trên CPU."),
  B("**DenseNet121** [17]: mỗi lớp nhận đặc trưng của mọi lớp trước trong khối (dense connection), tái sử dụng đặc trưng hiệu quả; khoảng 7,0 triệu tham số. Đây là kiến trúc nền của CheXNet [3]."),
  P("Lớp phân loại cuối được thay bằng Dropout (p = 0,3) và một lớp tuyến tính 2 đầu ra; xác suất viêm phổi P(viêm phổi) được tính bằng softmax. Toàn bộ mạng được tinh chỉnh (fine-tune)."),
  H2("2.5. Huấn luyện"),
  P("Để bù mất cân bằng lớp, sử dụng hàm mất mát entropy chéo có trọng số nghịch tần suất (công thức 2.1), trong đó N là số mẫu, C = 2 là số lớp, N_{c} là số mẫu của lớp c, p_{n,y} là xác suất mô hình gán cho nhãn đúng của mẫu n:"),
  EQ_CE(),
  P(`Trọng số thu được là ${num(1.939, 2)} cho lớp bình thường và ${num(0.674, 2)} cho lớp viêm phổi. Bộ tối ưu AdamW [18] với tốc độ học ban đầu 3×10⁻⁴, weight decay 10⁻⁴, lịch giảm tốc độ học dạng cosine; kích thước lô 32 (ResNet18) và 24 (DenseNet121). Sau mỗi epoch, mô hình được đánh giá trên tập kiểm định; trọng số có AUC kiểm định cao nhất được lưu lại, huấn luyện dừng sớm nếu AUC không cải thiện sau 3 epoch. Hạt ngẫu nhiên cố định (seed = 42). Toàn bộ thực nghiệm chạy trên CPU Intel Core i5-14400 (16 luồng) do máy không có GPU hỗ trợ CUDA.`),
  P("Ngưỡng quyết định mặc định là 0,5. Ngoài ra, ngưỡng tối ưu theo chỉ số Youden (công thức 2.2) được chọn **trên tập kiểm định** rồi áp dụng cho tập kiểm tra, tránh việc \"nhìn trộm\" tập kiểm tra:"),
  EQ_J(),
  H2("2.6. Giải thích mô hình bằng Grad-CAM"),
  P("Grad-CAM [10] tạo bản đồ nhiệt cho biết vùng nào trên ảnh đóng góp nhiều nhất vào điểm số của một lớp c. Gọi *A*^{k} là bản đồ đặc trưng thứ k (kích thước 7×7 với đầu vào 224×224) của lớp tích chập cuối, *y*^{c} là điểm (logit) của lớp c trước softmax. Trọng số tầm quan trọng của kênh k được tính bằng trung bình toàn cục của gradient (công thức 2.3), với Z là số vị trí không gian:"),
  EQ_ALPHA(),
  P("Bản đồ Grad-CAM là tổ hợp tuyến tính có trọng số của các bản đồ đặc trưng, đi qua hàm ReLU để chỉ giữ các vùng có ảnh hưởng dương tới lớp c (công thức 2.4). Bản đồ sau đó được nội suy song tuyến lên 224×224, chuẩn hoá về [0, 1] và chồng lên ảnh gốc bằng bảng màu JET (đỏ = ảnh hưởng mạnh)."),
  EQ_CAM(),
  P("Thuật toán được tự cài đặt bằng *forward hook* (lưu *A*^{k}) và *tensor hook* (lưu gradient ∂*y*^{c}/∂*A*^{k}) của PyTorch; lớp đích là khối *layer4* cuối của ResNet18 và lớp *norm5* của DenseNet121. Trong chuyên đề, bản đồ luôn được tính cho lớp \"viêm phổi\" để trả lời câu hỏi: *vùng nào khiến mô hình nghĩ đây là viêm phổi?*"),
  H2("2.7. Phương pháp đánh giá"),
  H3("2.7.1. Đánh giá hiệu năng phân loại"),
  P("Trên tập kiểm tra độc lập, tính các chỉ số trong Bảng 2.2. Khoảng tin cậy 95% của AUC được ước lượng bằng bootstrap 1.000 lần lấy mẫu lại có hoàn lại. Ngoài ra vẽ đường cong ROC, Precision–Recall và ma trận nhầm lẫn; độ nhạy được phân tích riêng cho viêm phổi do vi khuẩn và do virus."),
  CAPT("Bảng 2.2. Các chỉ số đánh giá phân loại"),
  TABLE(["Chỉ số", "Công thức", "Ý nghĩa lâm sàng"], [
    ["Độ chính xác (Accuracy)", "(TP + TN) / tổng", "Tỉ lệ dự đoán đúng chung"],
    ["Độ nhạy (Sensitivity, Recall)", "TP / (TP + FN)", "Khả năng không bỏ sót người bệnh"],
    ["Độ đặc hiệu (Specificity)", "TN / (TN + FP)", "Khả năng không báo động nhầm người khoẻ"],
    ["PPV (Precision)", "TP / (TP + FP)", "Xác suất thật sự bệnh khi mô hình báo dương"],
    ["NPV", "TN / (TN + FN)", "Xác suất thật sự khoẻ khi mô hình báo âm"],
    ["F1", "2·PPV·Sens / (PPV + Sens)", "Trung bình điều hoà PPV và độ nhạy"],
    ["ROC-AUC", "Diện tích dưới đường ROC", "Khả năng phân biệt, không phụ thuộc ngưỡng"],
  ], [2700, 2800, 3571]),
  new Paragraph({ spacing: { after: 120 }, children: [] }),
  H3("2.7.2. Đánh giá độ tin cậy của lời giải thích"),
  P("Vì bộ dữ liệu không có chú thích vị trí tổn thương, lời giải thích được kiểm chứng bằng ba phép thử không cần nhãn vị trí:"),
  B("**Sanity check ngẫu nhiên hoá mô hình** [12]: khởi tạo lại ngẫu nhiên toàn bộ trọng số rồi tính lại Grad-CAM trên 50 ảnh viêm phổi; đo tương quan hạng Spearman giữa bản đồ của mô hình đã huấn luyện và mô hình ngẫu nhiên. Tương quan thấp chứng tỏ Grad-CAM thực sự phụ thuộc vào những gì mô hình đã học, không chỉ phản ánh cấu trúc ảnh."),
  B("**Deletion test** (dựa trên ý tưởng của Petsiuk và cộng sự [19]): trên 100 ảnh viêm phổi, che 20% điểm ảnh có giá trị Grad-CAM cao nhất và so sánh mức giảm P(viêm phổi) với việc che 20% điểm ảnh ngẫu nhiên. Nếu Grad-CAM trung thực, che vùng Grad-CAM phải làm xác suất giảm mạnh hơn rõ rệt."),
  B("**Tỉ lệ năng lượng vùng trung tâm**: phần trăm tổng giá trị Grad-CAM nằm trong khung trung tâm (bỏ 15% viền mỗi phía, chiếm 49% diện tích ảnh) – một chỉ báo thô để phát hiện mô hình dựa vào viền ảnh, chữ đánh dấu hay thiết bị ngoài lồng ngực."),
  H2("2.8. Công cụ thực hiện"),
  P("Ngôn ngữ Python 3.11; PyTorch 2.5.1 và torchvision 0.20.1 (mô hình, huấn luyện, Grad-CAM); scikit-learn (chia dữ liệu, chỉ số); OpenCV, Matplotlib (xử lý và trực quan hoá ảnh); Streamlit (ứng dụng minh hoạ). Mã nguồn được tổ chức thành các bước độc lập: *prepare_data.py → train.py → evaluate.py → explain.py → app.py* (Phụ lục)."),
];

// ---------- CHƯƠNG 3, 4 (nội dung phụ thuộc kết quả) ----------
const ch3 = R.chapter3({ ...ctx, H1, H2, H3, P, B, IMG, CAPT, TABLE, PARAMS, Paragraph });
const ch4 = R.chapter4({ ...ctx, H1, H2, H3, P, B, N });

// ---------- Tài liệu tham khảo ----------
const refs = [
  "World Health Organization. Pneumonia in children – Fact sheet. Geneva: WHO; 2022. Truy cập tại: https://www.who.int/news-room/fact-sheets/detail/pneumonia",
  "Wang X, Peng Y, Lu L, Lu Z, Bagheri M, Summers RM. ChestX-ray8: Hospital-scale chest X-ray database and benchmarks on weakly-supervised classification and localization of common thorax diseases. In: Proceedings of the IEEE CVPR; 2017. p. 2097–2106.",
  "Rajpurkar P, Irvin J, Zhu K, Yang B, Mehta H, Duan T, et al. CheXNet: Radiologist-level pneumonia detection on chest X-rays with deep learning. arXiv:1711.05225; 2017.",
  "Irvin J, Rajpurkar P, Ko M, Yu Y, Ciurea-Ilcus S, Chute C, et al. CheXpert: A large chest radiograph dataset with uncertainty labels and expert comparison. In: Proceedings of the AAAI Conference on Artificial Intelligence. 2019;33:590–597.",
  "Kermany DS, Goldbaum M, Cai W, Valentim CCS, Liang H, Baxter SL, et al. Identifying medical diagnoses and treatable diseases by image-based deep learning. Cell. 2018;172(5):1122–1131.e9.",
  "Rahman T, Chowdhury MEH, Khandakar A, Islam KR, Islam KF, Mahbub ZB, et al. Transfer learning with deep convolutional neural network (CNN) for pneumonia detection using chest X-ray. Applied Sciences. 2020;10(9):3233.",
  "Zech JR, Badgeley MA, Liu M, Costa AB, Titano JJ, Oermann EK. Variable generalization performance of a deep learning model to detect pneumonia in chest radiographs: A cross-sectional study. PLoS Medicine. 2018;15(11):e1002683.",
  "DeGrave AJ, Janizek JD, Lee SI. AI for radiographic COVID-19 detection selects shortcuts over signal. Nature Machine Intelligence. 2021;3:610–619.",
  "Zhou B, Khosla A, Lapedriza A, Oliva A, Torralba A. Learning deep features for discriminative localization. In: Proceedings of the IEEE CVPR; 2016. p. 2921–2929.",
  "Selvaraju RR, Cogswell M, Das A, Vedantam R, Parikh D, Batra D. Grad-CAM: Visual explanations from deep networks via gradient-based localization. In: Proceedings of the IEEE ICCV; 2017. p. 618–626.",
  "Chattopadhay A, Sarkar A, Howlader P, Balasubramanian VN. Grad-CAM++: Generalized gradient-based visual explanations for deep convolutional networks. In: IEEE WACV; 2018. p. 839–847.",
  "Adebayo J, Gilmer J, Muelly M, Goodfellow I, Hardt M, Kim B. Sanity checks for saliency maps. In: Advances in Neural Information Processing Systems (NeurIPS). 2018;31.",
  "Saporta A, Gui X, Agrawal A, Pareek A, Truong SQH, Nguyen CDT, et al. Benchmarking saliency methods for chest X-ray interpretation. Nature Machine Intelligence. 2022;4:867–878.",
  "Nguyen HQ, Lam K, Le LT, Pham HH, Tran DQ, Nguyen DB, et al. VinDr-CXR: An open dataset of chest X-rays with radiologist's annotations. Scientific Data. 2022;9:429.",
  "Pham HH, Le TT, Tran DQ, Ngo DT, Nguyen HQ. Interpreting chest X-rays via CNNs that exploit hierarchical disease dependencies and uncertainty labels. Neurocomputing. 2021;437:186–194.",
  "He K, Zhang X, Ren S, Sun J. Deep residual learning for image recognition. In: Proceedings of the IEEE CVPR; 2016. p. 770–778.",
  "Huang G, Liu Z, van der Maaten L, Weinberger KQ. Densely connected convolutional networks. In: Proceedings of the IEEE CVPR; 2017. p. 4700–4708.",
  "Loshchilov I, Hutter F. Decoupled weight decay regularization. In: International Conference on Learning Representations (ICLR); 2019.",
  "Petsiuk V, Das A, Saenko K. RISE: Randomized input sampling for explanation of black-box models. In: British Machine Vision Conference (BMVC); 2018.",
];
const refSection = [
  new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun("TÀI LIỆU THAM KHẢO")] }),
  ...refs.map((r) => new Paragraph({ numbering: { reference: "refs", level: 0 }, alignment: AlignmentType.JUSTIFIED,
    spacing: { after: 80 }, children: [new TextRun({ text: r, size: 24 })] })),
];

// ---------- Phụ lục ----------
const mono = (t) => new Paragraph({ spacing: { after: 0, line: 240 }, shading: { fill: "F2F4F5", type: ShadingType.CLEAR, color: "auto" },
  children: [new TextRun({ text: t, font: "Courier New", size: 18 })] });
const codeBlock = (txt) => txt.split("\n").map(mono);
const appendix = [
  new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun("PHỤ LỤC. MÃ NGUỒN")] }),
  H2("A. Cấu trúc thư mục và cách chạy"),
  ...codeBlock(`ChestXray_GradCAM/
  src/config.py        cấu hình đường dẫn, kích thước ảnh, seed
  src/prepare_data.py  B1: chia lại train/val theo bệnh nhân, resize 256
  src/dataset.py       Dataset, augmentation, trọng số lớp
  src/model.py         ResNet18 / DenseNet121 + lớp đích Grad-CAM
  src/train.py         B2: fine-tune, AdamW + cosine, early stopping
  src/evaluate.py      B3: chỉ số, bootstrap CI, ROC/PR, ma trận nhầm lẫn
  src/gradcam.py       cài đặt Grad-CAM bằng hooks
  src/explain.py       B4: hình Grad-CAM, sanity check, deletion test
  app.py               B5: ứng dụng Streamlit

pip install -r requirements.txt
python src/prepare_data.py
python src/train.py --model resnet18 --epochs 8
python src/train.py --model densenet121 --epochs 5 --bs 24
python src/evaluate.py --models resnet18 densenet121
python src/explain.py --model resnet18
python src/explain.py --model densenet121
streamlit run app.py`),
  new Paragraph({ spacing: { after: 160 }, children: [] }),
  H2("B. Lõi thuật toán Grad-CAM (src/gradcam.py)"),
  ...codeBlock(`class GradCAM:
    def __init__(self, model, layer):
        self.model = model.eval()
        self._h = layer.register_forward_hook(self._forward_hook)

    def _forward_hook(self, module, inp, out):
        self.activations = out.detach()          # A^k
        out.register_hook(self._save_grad)       # dy^c/dA^k
        return out.clone()

    def _save_grad(self, grad):
        self.gradients = grad.detach()

    def __call__(self, x, class_idx=None, relu=True):
        self.model.zero_grad(set_to_none=True)
        logits = self.model(x.requires_grad_(True))
        probs = F.softmax(logits, dim=1)[0].detach()
        if class_idx is None:
            class_idx = int(probs.argmax())
        logits[0, class_idx].backward()
        A, dA = self.activations[0], self.gradients[0]
        weights = dA.mean(dim=(1, 2))              # alpha_k^c
        cam = (weights[:, None, None] * A).sum(0)  # sum_k alpha_k A^k
        if relu:
            cam = F.relu(cam)
        cam = F.interpolate(cam[None, None], size=x.shape[-2:],
                            mode="bilinear", align_corners=False)[0, 0]
        cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)
        return cam.cpu().numpy(), probs.cpu().numpy(), class_idx`),
];

// ---------- tài liệu ----------
const doc = new Document({
  creator: "Học viên cao học",
  title: "Chẩn đoán viêm phổi trên X-quang ngực có giải thích bằng Grad-CAM",
  styles: {
    default: { document: { run: { font: FONT, size: BODY }, paragraph: { spacing: { line: 312 } } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 30, bold: true, color: "0F4C46" },
        paragraph: { spacing: { before: 240, after: 200 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 27, bold: true },
        paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true, italics: true },
        paragraph: { spacing: { before: 180, after: 100 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [
        { level: 0, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720, hanging: 360 } } } },
        { level: 1, format: LevelFormat.BULLET, text: "+", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 1080, hanging: 360 } } } }] },
      { reference: "nums", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "(%1)", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 720, hanging: 432 } } } }] },
      { reference: "nums2", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
      { reference: "refs", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "[%1]", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 567, hanging: 567 } } } }] },
    ],
  },
  sections: [
    { properties: { page: { size: { width: 11906, height: 16838 },
        margin: { top: 1134, bottom: 1134, left: 1701, right: 1134 } } },
      children: cover },
    { properties: { page: { size: { width: 11906, height: 16838 }, pageNumbers: { start: 1 },
        margin: { top: 1134, bottom: 1134, left: 1701, right: 1134 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
        children: [new TextRun({ children: [PageNumber.CURRENT], size: 22 })] })] }) },
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
          children: [new TextRun({ text: "MỤC LỤC", bold: true, size: 30, color: "0F4C46" })] }),
        new TableOfContents("Mục lục", { hyperlink: true, headingStyleRange: "1-3" }),
        new Paragraph({ children: [new PageBreak()] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
          children: [new TextRun({ text: "DANH MỤC TỪ VIẾT TẮT", bold: true, size: 30, color: "0F4C46" })] }),
        TABLE(["Từ viết tắt", "Diễn giải"], abbr, [2200, 6871]),
        ...ch1, ...ch2, ...ch3, ...ch4, ...refSection, ...appendix,
      ] },
  ],
});

Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(DEST, buf); console.log("Wrote", DEST); });
