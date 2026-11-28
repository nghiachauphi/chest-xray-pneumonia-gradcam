// Nội dung slide + lời thuyết trình (15 phút) – sinh từ số liệu thật
const best = ({ M, MODELS }) => MODELS.reduce((a, b) => (M[b].test_auc > M[a].test_auc ? b : a));
const headlineKey = () => "at_0_5";
const ex = (c) => c.EX[best(c)];
const absRange = (c) => {
  const v = Object.values(ex(c).sanity).map((s) => s.spearman_abs_mean);
  return [Math.min(...v), Math.max(...v)];
};

function resultTitle(c) {
  const b = best(c);
  return `${c.NAMES[b]}: AUC ${c.num(c.M[b].test_auc)} trên tập kiểm tra`;
}
function headlineStats(c) {
  const m = c.M[best(c)], r = m.at_0_5;
  return [[c.num(m.test_auc), "AUC (ROC)"], [c.pct(r.sensitivity), "Độ nhạy"], [c.pct(r.specificity), "Độ đặc hiệu"], [c.pct(r.accuracy), "Độ chính xác"]];
}
function thresholdPoints(c) {
  const m = c.M[best(c)], a = m.at_0_5, y = m.at_youden;
  return [
    `Ngưỡng 0,5: bỏ sót ${a.fn}/${a.fn + a.tp} ca viêm phổi, báo nhầm ${a.fp}/${a.fp + a.tn} ảnh bình thường`,
    `Ngưỡng Youden ${c.num(y.threshold, 2)} (chọn trên tập kiểm định): chỉ bỏ sót ${y.fn} ca, nhưng báo nhầm tăng lên ${y.fp}`,
    `Tập kiểm định gần như tách biệt hoàn toàn (AUC ${c.num(m.val_auc, 3)}) nên ngưỡng không chuyển giao sang tập kiểm tra → dịch chuyển phân phối`,
    `Mục đích sàng lọc: ưu tiên độ nhạy, NPV ${c.pct(a.npv)}`,
  ];
}
function cmCaption(c) {
  return "Trái: ngưỡng 0,5 · Phải: ngưỡng Youden. Lỗi chủ yếu là dương tính giả – hiện tượng chung của các nghiên cứu trên bộ dữ liệu này (tỉ lệ viêm phổi trong tập huấn luyện cao, tập kiểm tra có phân phối khác).";
}
function camObservations() {
  return [
    ["Ca viêm phổi", "Vùng nóng nằm trong trường phổi, trùng vùng mờ đục; tổn thương hai bên → nổi bật cả hai phổi"],
    ["Ảnh bình thường", "Gần như không có kích hoạt cho lớp \"viêm phổi\""],
    ["Giới hạn", "Bản đồ 7×7 chỉ cho biết vùng quan trọng, không khoanh ranh giới tổn thương"],
  ];
}
function errorCards(c) {
  const a = c.M[best(c)].at_0_5;
  return [
    [`Dương tính giả (${a.fp} ca)`, "Grad-CAM phủ rộng phổi phải; nhu mô mờ hơn bình thường (độ xuyên thấu thấp). Mô hình quá tự tin: P ≈ 1,00 → cần hiệu chỉnh xác suất"],
    [`Âm tính giả (${a.fn} ca)`, "Kích hoạt nhỏ, nằm ngoài nhu mô (thành ngực, rốn phổi) → mô hình không \"thấy\" tổn thương"],
  ];
}
function deletionCaption(c) {
  const d = ex(c).deletion["20%"];
  return `Che 20% vùng Grad-CAM cao nhất: P(viêm phổi) giảm ${c.num(d.drop_gradcam, 2)}, ${c.pct(d.flip_gradcam, 0)} ảnh đổi nhãn. Che 20% ngẫu nhiên: gần như không đổi (${c.pct(d.flip_random, 0)} đổi nhãn). ${ex(c).deletion_n} ảnh viêm phổi.`;
}
function sanityValue(c) {
  const [lo, hi] = absRange(c);
  return `|ρ| = ${c.num(lo, 2)}–${c.num(hi, 2)}`;
}
function sanityCaption(c) {
  return `Tương quan Spearman giữa Grad-CAM của mô hình đã huấn luyện và mô hình bị ngẫu nhiên hoá dần (lớp cuối → toàn bộ), ${ex(c).sanity_n} ảnh. Tương quan thấp → bản đồ phụ thuộc vào tri thức mô hình đã học: vượt qua sanity check.`;
}
function conclusion(c) {
  const b = best(c), m = c.M[b];
  return [
    ["Đạt được", [
      `${c.NAMES[b]}: AUC ${c.num(m.test_auc)}, độ nhạy ${c.pct(m.at_0_5.sensitivity)} – vượt công trình gốc (AUC 0,968)`,
      "Grad-CAM tự cài đặt, tập trung vào trường phổi",
      "Lời giải thích được kiểm chứng: sanity check, deletion test",
      "Demo Streamlit chạy trên CPU",
    ]],
    ["Hạn chế", [
      "Một bệnh viện, chỉ trẻ 1–5 tuổi, chưa ngoại kiểm",
      `Độ đặc hiệu ${c.pct(m.at_0_5.specificity)}; mô hình quá tự tin ở ca sai`,
      "Grad-CAM độ phân giải thấp, chưa được bác sĩ thẩm định",
    ]],
    ["Hướng phát triển", [
      "Ngoại kiểm trên VinDr-CXR và dữ liệu bệnh viện Việt Nam",
      "Phân đoạn phổi trước khi phân loại; bài toán đa lớp",
      "Hiệu chỉnh xác suất, ước lượng độ bất định",
      "So sánh Grad-CAM++, Score-CAM; khảo sát bác sĩ",
    ]],
  ];
}

const notes = [
  // 0 – tiêu đề (~0,5 phút)
  "Kính chào thầy cô và các bạn. Em xin trình bày chuyên đề: Chẩn đoán viêm phổi trên X-quang ngực có giải thích bằng Grad-CAM. Bài gồm bốn phần: đặt vấn đề, phương pháp, kết quả – thảo luận, và kết luận. Thời lượng khoảng 15 phút.",
  // 1 – bối cảnh (~1 phút)
  "Theo WHO, năm 2019 viêm phổi đã cướp đi sinh mạng khoảng 740 nghìn trẻ dưới 5 tuổi, chiếm 14% số ca tử vong ở nhóm tuổi này. X-quang ngực là công cụ rẻ và phổ biến nhất, nhưng đọc phim phụ thuộc kinh nghiệm và tuyến cơ sở thường thiếu bác sĩ chẩn đoán hình ảnh. AI có thể hỗ trợ, nhưng mô hình học sâu là hộp đen: bác sĩ cần biết mô hình dựa vào đâu để quyết định. Đó là lý do chuyên đề kết hợp phân loại với giải thích bằng Grad-CAM.",
  // 2 – tình hình nghiên cứu (~1,5 phút)
  "Về tình hình nghiên cứu: năm 2016 Zhou đề xuất CAM; năm 2017 Selvaraju tổng quát hoá thành Grad-CAM, áp dụng cho mọi CNN; cùng năm, CheXNet của Rajpurkar dùng DenseNet121 phát hiện viêm phổi. Năm 2018 Kermany công bố bộ dữ liệu mà chuyên đề sử dụng trên tạp chí Cell, đạt AUC 0,968. Tuy nhiên các nghiên cứu phản biện cho thấy mô hình có thể kém khái quát (Zech), học đường tắt (DeGrave), và bản đồ saliency có thể không phản ánh mô hình (Adebayo). Trong nước có bộ VinDr-CXR 18 nghìn ảnh và công trình của nhóm Phạm Huy Hiệu trên CheXpert. Khoảng trống: nhiều công trình báo cáo độ chính xác cao nhưng ít kiểm chứng lời giải thích.",
  // 3 – mục tiêu (~0,75 phút)
  "Chuyên đề có bốn mục tiêu: một, huấn luyện và so sánh ResNet18 với DenseNet121; hai, tự cài đặt Grad-CAM và phân tích ca đúng, ca sai; ba, kiểm chứng định lượng lời giải thích; bốn, xây dựng ứng dụng demo.",
  // 4 – dữ liệu (~1,25 phút)
  "Dữ liệu gồm 5.856 ảnh X-quang ngực trẻ em 1–5 tuổi. Tập kiểm định gốc chỉ có 16 ảnh nên em gộp lại với tập huấn luyện rồi chia 90/10, có phân tầng theo nhãn và đặc biệt là nhóm theo bệnh nhân, để không có bệnh nhân nào xuất hiện ở cả hai tập – tránh rò rỉ dữ liệu. Tập kiểm tra gốc 624 ảnh được giữ nguyên để so sánh với các nghiên cứu khác. Dữ liệu mất cân bằng, viêm phổi gấp khoảng 3 lần bình thường.",
  // 5 – phương pháp (~1,25 phút)
  "Quy trình: ảnh được chuyển xám, resize, tăng cường bằng cắt, xoay nhẹ, đổi độ sáng – em không lật ngang vì tim nằm bên trái là đặc điểm giải phẫu. Mô hình là CNN học chuyển giao từ ImageNet, tinh chỉnh toàn bộ. Để xử lý mất cân bằng, em dùng entropy chéo có trọng số; tối ưu AdamW với lịch cosine, dừng sớm theo AUC kiểm định. Toàn bộ chạy trên CPU. Đánh giá bằng AUC có khoảng tin cậy bootstrap, độ nhạy, độ đặc hiệu, và ngưỡng Youden chọn trên tập kiểm định.",
  // 6 – Grad-CAM (~1,5 phút)
  "Grad-CAM hoạt động qua bốn bước. Một: lấy bản đồ đặc trưng của lớp tích chập cuối, kích thước 7×7 với K kênh. Hai: lan truyền ngược gradient của điểm lớp viêm phổi về các bản đồ này. Ba: lấy trung bình gradient trên toàn bản đồ để được trọng số alpha cho từng kênh – kênh nào làm tăng điểm viêm phổi nhiều thì quan trọng. Bốn: tổ hợp tuyến tính các bản đồ theo trọng số, qua ReLU để giữ ảnh hưởng dương, rồi phóng to lên kích thước ảnh và chồng màu. Ưu điểm là không cần sửa kiến trúc hay huấn luyện lại. Em tự cài đặt bằng hook của PyTorch.",
  // 7 – kết quả
  (c) => {
    const b = best(c), m = c.M[b], o = c.MODELS.find((x) => x !== b);
    let t = `Trên 624 ảnh kiểm tra, ${c.NAMES[b]} đạt AUC ${c.num(m.test_auc)}, khoảng tin cậy 95% từ ${c.num(m.test_auc_ci95[0])} đến ${c.num(m.test_auc_ci95[1])}. Ở ngưỡng 0,5: độ nhạy ${c.pct(m.at_0_5.sensitivity)}, độ đặc hiệu ${c.pct(m.at_0_5.specificity)}, độ chính xác ${c.pct(m.at_0_5.accuracy)}. `;
    if (o) t += `${c.NAMES[o]} đạt AUC ${c.num(c.M[o].test_auc)} và độ nhạy ${c.pct(c.M[o].at_0_5.sensitivity)}; khoảng tin cậy hai mô hình chồng lấn nên khác biệt không có ý nghĩa thống kê. `;
    t += "So với công trình gốc của Kermany (AUC 0,968, độ chính xác 92,8%), kết quả cao hơn về AUC, độ chính xác và độ nhạy.";
    return t;
  },
  // 8 – ngưỡng (~1 phút)
  (c) => {
    const m = c.M[best(c)];
    return `Ma trận nhầm lẫn cho thấy lỗi chủ yếu là dương tính giả: ${m.at_0_5.fp} ảnh bình thường bị báo nhầm, chỉ ${m.at_0_5.fn} ca viêm phổi bị bỏ sót. Khi dùng ngưỡng Youden chọn trên tập kiểm định, độ nhạy tăng nhưng độ đặc hiệu giảm; với DenseNet121, ngưỡng Youden lại cao hơn 0,5 – tức ngưỡng "tối ưu" dao động mạnh giữa hai mô hình. Nguyên nhân là tập kiểm định cùng nguồn với tập huấn luyện nên gần như tách biệt hoàn toàn, ngưỡng chọn trên đó không chuyển giao được – đây là bằng chứng của dịch chuyển phân phối, và cho thấy khi triển khai thực tế cần hiệu chỉnh ngưỡng trên dữ liệu của chính bệnh viện.`;
  },
  // 9 – Grad-CAM kết quả (~1,25 phút)
  () => "Đây là bản đồ Grad-CAM cho lớp viêm phổi. Ba ảnh viêm phổi đầu: vùng nóng nằm trong trường phổi, trùng với vùng mờ đục; ca thứ ba có tổn thương hai bên và Grad-CAM nổi bật cả hai phổi. Ảnh bình thường bên phải gần như không có kích hoạt. Mô hình không dựa vào chữ R hay dây điện cực. Hạn chế là bản đồ chỉ 7×7 nên khá thô.",
  // 10 – ca sai (~1 phút)
  () => "Grad-CAM đặc biệt hữu ích khi phân tích ca sai. Với dương tính giả, bản đồ phủ rộng phổi phải – nhìn ảnh gốc thấy nhu mô mờ hơn bình thường, mô hình phản ứng với đặc điểm giống tổn thương. Mô hình còn quá tự tin, xác suất gần 1. Với âm tính giả, kích hoạt nhỏ và nằm ngoài nhu mô – mô hình không thấy tổn thương. Những phân tích này định hướng cải tiến: hiệu chỉnh xác suất, phân đoạn phổi.",
  // 11 – kiểm chứng (~1,5 phút)
  (c) => {
    const d = ex(c).deletion["20%"], [lo, hi] = absRange(c);
    return `Câu hỏi quan trọng: lời giải thích có đáng tin không? Phép thứ nhất là sanity check của Adebayo: em ngẫu nhiên hoá dần trọng số từ lớp cuối xuống. Nếu Grad-CAM chỉ phản ánh cấu trúc ảnh thì bản đồ sẽ không đổi. Kết quả tương quan chỉ ${c.num(lo, 2)} đến ${c.num(hi, 2)} – bản đồ thay đổi gần như hoàn toàn, tức Grad-CAM thực sự phụ thuộc vào mô hình. Phép thứ hai là deletion test: che 20% vùng Grad-CAM cao nhất làm xác suất viêm phổi giảm ${c.num(d.drop_gradcam, 2)} và ${c.pct(d.flip_gradcam, 0)} ảnh đổi nhãn, trong khi che ngẫu nhiên gần như không ảnh hưởng. Vậy vùng Grad-CAM quan trọng thật, dù mức giảm còn khiêm tốn vì bằng chứng viêm phổi phân bố rộng.`;
  },
  // 12 – kết luận (~1 phút)
  () => "Tóm lại, chuyên đề đã xây dựng hệ thống phân loại viêm phổi đạt AUC trên 0,99, có giải thích bằng Grad-CAM và đã kiểm chứng định lượng lời giải thích. Hạn chế chính là dữ liệu một trung tâm, độ đặc hiệu còn thấp hơn độ nhạy và lời giải thích chưa được bác sĩ thẩm định. Hướng phát triển: ngoại kiểm trên dữ liệu Việt Nam như VinDr-CXR, phân đoạn phổi, hiệu chỉnh xác suất và so sánh các phương pháp giải thích khác.",
  // 13 – cảm ơn
  "Em xin cảm ơn thầy cô và các bạn đã lắng nghe. Nếu thời gian cho phép, em xin demo nhanh ứng dụng Streamlit. Em rất mong nhận được câu hỏi và góp ý.",
];

module.exports = { best, headlineKey, resultTitle, headlineStats, thresholdPoints, cmCaption, camObservations,
  errorCards, deletionCaption, sanityValue, sanityCaption, conclusion, notes };
