// Nội dung Chương 3 và 4 – sinh từ số liệu thật
function bestModel({ M, MODELS }) {
  return MODELS.reduce((a, b) => (M[b].test_auc > M[a].test_auc ? b : a));
}

function chapter3(c) {
  const { M, S, EX, H, MODELS, NAMES, pct, num, vn, H1, H2, H3, P, B, IMG, CAPT, TABLE, PARAMS, Paragraph } = c;
  const best = bestModel(c);
  const bm = M[best], b5 = bm.at_0_5, by = bm.at_youden;
  const other = MODELS.find((m) => m !== best);
  const out = [];
  const gap = () => new Paragraph({ spacing: { after: 120 }, children: [] });

  out.push(H1("3. KẾT QUẢ VÀ THẢO LUẬN"));

  // 3.1 Huấn luyện
  out.push(H2("3.1. Quá trình huấn luyện"));
  const histTxt = MODELS.map((m) => {
    const h = H[m], t = h.reduce((a, r) => a + r.time_s, 0) / 60;
    return `${NAMES[m]} huấn luyện ${h.length} epoch (khoảng ${Math.round(t)} phút trên CPU), đạt AUC kiểm định cao nhất ${num(M[m].val_auc, 4)} tại epoch ${M[m].best_epoch}`;
  }).join("; ");
  out.push(P(`${histTxt}. Do hai mô hình được huấn luyện song song trên cùng CPU nên thời gian chỉ mang tính tham khảo. Hình 3.1 cho thấy hàm mất mát huấn luyện giảm đều, độ chính xác kiểm định tăng dần và ổn định ở các epoch cuối khi tốc độ học giảm theo lịch cosine. Đường mất mát kiểm định có dao động ở giai đoạn đầu (tốc độ học còn lớn) nhưng AUC kiểm định luôn duy trì trên 0,99 – cho thấy mô hình sớm học được đặc trưng phân biệt, còn dao động chủ yếu đến từ vị trí của ngưỡng 0,5. Khoảng cách giữa đường huấn luyện và kiểm định ở cuối quá trình nhỏ, không có dấu hiệu quá khớp nghiêm trọng; cơ chế lưu mô hình theo AUC kiểm định tốt nhất giúp tránh dùng trọng số ở epoch bị dao động.`));
  MODELS.forEach((m, i) => out.push(...IMG(`history_${m}.png`, 6.0, `Hình 3.${1 + i}. Đường cong huấn luyện của ${NAMES[m]}`)));
  let fig = 1 + MODELS.length;

  // 3.2 Hiệu năng
  out.push(H2("3.2. Hiệu năng phân loại trên tập kiểm tra"));
  out.push(P(`Bảng 3.1 tổng hợp kết quả trên ${vn(S.test.NORMAL + S.test.PNEUMONIA)} ảnh của tập kiểm tra độc lập – tập ảnh mô hình chưa từng thấy trong quá trình huấn luyện và chọn mô hình.`));
  out.push(CAPT("Bảng 3.1. Kết quả phân loại trên tập kiểm tra"));
  const rows = [];
  for (const m of MODELS) for (const [k, lab] of [["at_0_5", "0,5"], ["at_youden", `Youden (${num(M[m].at_youden.threshold, 2)})`]]) {
    const r = M[m][k];
    rows.push([`${NAMES[m]}`, lab, k === "at_0_5" ? `${num(M[m].test_auc)} (${num(M[m].test_auc_ci95[0])}–${num(M[m].test_auc_ci95[1])})` : "như trên",
      pct(r.accuracy), pct(r.sensitivity), pct(r.specificity), pct(r.precision), pct(r.npv), num(r.f1)]);
  }
  out.push(TABLE(["Mô hình", "Ngưỡng", "AUC (CI 95%)", "Acc", "Độ nhạy", "Độ đặc hiệu", "PPV", "NPV", "F1"], rows,
    [1250, 1150, 1650, 820, 860, 960, 800, 800, 781]));
  out.push(gap());
  let cmp = "";
  if (other) {
    const o = M[other];
    const overlap = !(o.test_auc_ci95[1] < bm.test_auc_ci95[0] || bm.test_auc_ci95[1] < o.test_auc_ci95[0]);
    cmp = ` ${NAMES[other]} đạt AUC ${num(o.test_auc)} (CI 95%: ${num(o.test_auc_ci95[0])}–${num(o.test_auc_ci95[1])}), độ nhạy ${pct(o.at_0_5.sensitivity)} và độ đặc hiệu ${pct(o.at_0_5.specificity)} ở ngưỡng 0,5. ` +
      (overlap ? `Khoảng tin cậy của hai mô hình chồng lấn nhau, nên khác biệt về AUC không có ý nghĩa thống kê rõ ràng. ${NAMES[best]} nhỉnh hơn về AUC, còn ${NAMES[other]} nhỉnh hơn về độ nhạy (bỏ sót ${o.at_0_5.fn} so với ${b5.fn} ca). Với số phép tính ít hơn (khoảng 1,8 so với 2,8 GFLOPs mỗi ảnh) và kiến trúc đơn giản, ResNet18 là lựa chọn hợp lý cho triển khai trên phần cứng hạn chế, trong khi DenseNet121 có ít tham số hơn (7,0 so với 11,2 triệu).`
        : `Khoảng tin cậy hai mô hình không chồng lấn, cho thấy ${NAMES[best]} tốt hơn có ý nghĩa.`);
  }
  out.push(P(`Mô hình tốt nhất theo AUC là **${NAMES[best]}** với AUC = ${num(bm.test_auc)} (CI 95%: ${num(bm.test_auc_ci95[0])}–${num(bm.test_auc_ci95[1])}) và PR-AUC = ${num(bm.test_pr_auc)}. Ở ngưỡng 0,5, mô hình đạt độ chính xác ${pct(b5.accuracy)}, **độ nhạy ${pct(b5.sensitivity)}** (chỉ bỏ sót ${b5.fn}/${b5.fn + b5.tp} ca viêm phổi), độ đặc hiệu ${pct(b5.specificity)} (${b5.fp}/${b5.fp + b5.tn} ảnh bình thường bị báo nhầm), NPV ${pct(b5.npv)} và F1 = ${num(b5.f1)}.${cmp}`));
  out.push(...IMG("roc_pr.png", 6.1, `Hình 3.${fig++}. Đường cong ROC và Precision–Recall trên tập kiểm tra`));
  out.push(...IMG(`cm_${best}.png`, 2.9, `Hình 3.${fig++}. Ma trận nhầm lẫn của ${NAMES[best]} ở ngưỡng 0,5`));
  out.push(P(`**Mất cân đối giữa độ nhạy và độ đặc hiệu.** Lỗi của mô hình chủ yếu là dương tính giả (${b5.fp} ca) thay vì âm tính giả (${b5.fn} ca). Hiện tượng này đã được ghi nhận ở hầu hết công trình dùng bộ dữ liệu Kermany và có thể giải thích bởi: (i) tập huấn luyện có tỉ lệ viêm phổi cao (~74%), dù đã dùng trọng số lớp; (ii) một số ảnh bình thường trong tập kiểm tra có chất lượng hoặc tư thế chụp khác biệt (xoay, hít vào chưa đủ sâu khiến phổi mờ hơn) – đặc điểm dễ bị nhầm với tổn thương; (iii) nhãn của tập kiểm tra được tạo trong một đợt đánh giá riêng nên phân phối ảnh không hoàn toàn giống tập huấn luyện. Về góc độ sàng lọc lâm sàng, việc ưu tiên độ nhạy và NPV cao (${pct(b5.npv)}) là chấp nhận được: một kết quả \"bình thường\" của mô hình rất đáng tin cậy, còn các ca dương tính cần bác sĩ xác nhận.`));
  out.push(P(`**Ngưỡng Youden.** Ngưỡng tối ưu chọn trên tập kiểm định là ${num(by.threshold, 2)}, thấp hơn 0,5. Khi áp dụng sang tập kiểm tra, độ nhạy tăng lên ${pct(by.sensitivity)} (chỉ còn ${by.fn} ca bỏ sót) nhưng độ đặc hiệu giảm còn ${pct(by.specificity)}. Điều này cho thấy tập kiểm định – cùng nguồn với tập huấn luyện – gần như tách biệt hoàn toàn (AUC ≈ ${num(bm.val_auc, 3)}) nên ngưỡng chọn trên đó không chuyển giao tốt sang tập kiểm tra có phân phối khác. ${other ? ` Với ${NAMES[other]}, ngưỡng Youden lại là ${num(M[other].at_youden.threshold, 2)} (cao hơn 0,5), cho độ nhạy ${pct(M[other].at_youden.sensitivity)} và độ đặc hiệu ${pct(M[other].at_youden.specificity)}. Ngưỡng \"tối ưu\" dao động mạnh giữa hai mô hình có AUC kiểm định gần như bằng nhau chính vì tập kiểm định quá dễ, không chứa đủ ca khó để đặt ngưỡng tốt.` : ""} Đây là bằng chứng thực nghiệm về **dịch chuyển phân phối** (distribution shift), củng cố nhận định của Zech và cộng sự [7] rằng cần hiệu chỉnh ngưỡng trên dữ liệu của chính cơ sở triển khai.`));

  // 3.3 subtype
  out.push(H2("3.3. Độ nhạy theo nhóm nguyên nhân viêm phổi"));
  const st = MODELS.map((m) => `${NAMES[m]}: vi khuẩn ${pct(M[m].sens_by_subtype.bacteria)}, virus ${pct(M[m].sens_by_subtype.virus)}`).join("; ");
  out.push(P(`Tập kiểm tra có ${S.pneumonia_subtypes_test.bacteria} ca viêm phổi do vi khuẩn và ${S.pneumonia_subtypes_test.virus} ca do virus. Độ nhạy ở ngưỡng 0,5 lần lượt là – ${st}. Cả hai nhóm đều được phát hiện với độ nhạy rất cao. Về hình ảnh học, viêm phổi do vi khuẩn thường biểu hiện đông đặc thuỳ khu trú, rõ nét; viêm phổi do virus thường có tổn thương mô kẽ lan toả hai bên, mờ nhạt, gần với hình ảnh bình thường. ResNet18 bỏ sót nhóm virus nhiều hơn một chút, còn DenseNet121 gần như không phân biệt hai nhóm; vì số ca bỏ sót chỉ vài ca, khác biệt này chưa đủ để kết luận.`));

  // 3.4 so sánh
  out.push(H2("3.4. So sánh với các nghiên cứu đã công bố"));
  out.push(CAPT("Bảng 3.2. So sánh với công trình gốc trên cùng tập kiểm tra 624 ảnh"));
  const cmpRows = [["Kermany và cs. 2018 [5]", "Inception V3", "0,968", "92,8%", "93,2%", "90,1%"]];
  for (const m of MODELS) cmpRows.push([`Chuyên đề này`, NAMES[m], num(M[m].test_auc), pct(M[m].at_0_5.accuracy), pct(M[m].at_0_5.sensitivity), pct(M[m].at_0_5.specificity)]);
  out.push(TABLE(["Nghiên cứu", "Mô hình", "AUC", "Acc", "Độ nhạy", "Độ đặc hiệu"], cmpRows, [2471, 1700, 1100, 1200, 1300, 1300]));
  out.push(gap());
  out.push(P(`So với công trình gốc, mô hình của chuyên đề đạt AUC, độ chính xác và độ nhạy cao hơn trên cùng tập kiểm tra, trong khi độ đặc hiệu thấp hơn – phản ánh lựa chọn ưu tiên không bỏ sót ca bệnh. Một số nghiên cứu khác báo cáo độ chính xác khoảng 98% [6], tuy nhiên thường chia lại dữ liệu ngẫu nhiên theo ảnh (không theo bệnh nhân) hoặc gộp cả tập kiểm tra vào quá trình chia, nên không so sánh trực tiếp được với thiết lập giữ nguyên tập kiểm tra gốc như ở đây. Cần lưu ý rằng mọi kết quả trên bộ dữ liệu này đều đến từ một bệnh viện duy nhất và nhóm bệnh nhi; hiệu năng trên người lớn hoặc dữ liệu đa trung tâm có thể thấp hơn đáng kể [7].`));

  // 3.5 Grad-CAM định tính
  out.push(H2("3.5. Kết quả giải thích bằng Grad-CAM"));
  out.push(H3("3.5.1. Phân tích định tính các ca dự đoán đúng"));
  out.push(...IMG(`gradcam_showcase_${best}.png`, 6.2, `Hình 3.${fig++}. Ảnh gốc (hàng trên) và Grad-CAM cho lớp \"viêm phổi\" (hàng dưới) – ${NAMES[best]}`));
  out.push(P(`Hình 3.${fig - 1} minh hoạ bản đồ Grad-CAM của ${NAMES[best]}. Với các ca viêm phổi được dự đoán đúng, vùng nóng (đỏ, vàng) tập trung trong **trường phổi**, trùng với các vùng mờ đục của nhu mô; ở ca có tổn thương hai bên, Grad-CAM làm nổi bật cả hai phế trường. Với ảnh bình thường, bản đồ cho lớp viêm phổi gần như không có vùng kích hoạt – mô hình không tìm thấy bằng chứng ủng hộ chẩn đoán viêm phổi. Điều này cho thấy mô hình chủ yếu dựa vào đặc điểm giải phẫu bệnh hợp lý thay vì chữ đánh dấu \"R\" ở góc ảnh hay thiết bị y tế (điện cực, dây dẫn).`));
  out.push(P(`Tuy nhiên, do bản đồ đặc trưng của lớp tích chập cuối chỉ có độ phân giải 7×7, mỗi ô tương ứng khoảng 32×32 điểm ảnh; bản đồ nhiệt vì vậy khá thô, chỉ cho biết **vùng** quan trọng chứ không khoanh chính xác ranh giới tổn thương, và đôi khi lan ra bờ tim, cơ hoành.`));
  if (other) {
    out.push(...IMG(`gradcam_showcase_${other}.png`, 6.2, `Hình 3.${fig++}. Grad-CAM của ${NAMES[other]} trên các ảnh kiểm tra khác`));
    out.push(P(`Với ${NAMES[other]} (Hình 3.${fig - 1}), bản đồ cũng tập trung trong trường phổi ở các ca viêm phổi và gần như trống ở ảnh bình thường. Khác biệt đáng kể là vùng kích hoạt của ${NAMES[other]} thường rộng và lan toả hơn, có ca trải thành một dải ngang qua cả hai phổi và trung thất. Hai mô hình đạt hiệu năng gần như nhau nhưng \"nhìn\" ảnh theo cách hơi khác nhau – một lưu ý quan trọng: bản đồ Grad-CAM là lời giải thích cho **một mô hình cụ thể**, không phải bản đồ tổn thương khách quan.`));
  }
  out.push(H3("3.5.2. Phân tích các ca dự đoán sai"));
  out.push(...IMG(`gradcam_cases_${best}.png`, 5.6, `Hình 3.${fig++}. Grad-CAM cho các ca TP, TN, FP, FN (${NAMES[best]})`));
  out.push(P(`Hình 3.${fig - 1} trình bày hai ca có độ tin cậy cao nhất trong mỗi nhóm (mỗi ca gồm ảnh gốc và Grad-CAM). Ở các ca **dương tính giả**, Grad-CAM phủ rộng gần như toàn bộ phổi phải; quan sát ảnh gốc cho thấy nhu mô ở các ảnh này mờ hơn ảnh bình thường điển hình (độ xuyên thấu thấp, hít vào chưa sâu), tức mô hình phản ứng với một đặc điểm hình ảnh giống tổn thương chứ không phải với chữ đánh dấu hay vật thể lạ. Ở các ca **âm tính giả**, vùng kích hoạt nhỏ và nằm ngoài nhu mô (sát thành ngực bên trái, vùng rốn phổi phải) – mô hình không \"nhìn thấy\" tổn thương, có thể vì tổn thương kín đáo hoặc ảnh có đặc điểm khác biệt với phần lớn dữ liệu huấn luyện. Cần lưu ý rằng mỗi bản đồ được chuẩn hoá về [0, 1] riêng, nên với ảnh có P(viêm phổi) ≈ 0 (như một ca TN có điểm nóng ở góc ảnh), những kích hoạt rất nhỏ cũng bị phóng đại thành màu đỏ – không nên diễn giải các điểm này như bằng chứng.`));
  out.push(P(`Đáng chú ý, mô hình đưa ra xác suất gần 1,0 cho các ca dương tính giả: mô hình **quá tự tin**, nên cần hiệu chỉnh xác suất (calibration) trước khi dùng như một điểm nguy cơ. Như vậy, Grad-CAM không chỉ minh hoạ ca đúng mà còn là công cụ gỡ lỗi hữu ích: nó giúp nhận diện những ca mà mô hình dựa vào vùng không hợp lý, từ đó định hướng thu thập thêm dữ liệu hoặc tiền xử lý (phân đoạn, cắt vùng phổi).`));

  // 3.6 định lượng
  out.push(H2("3.6. Kiểm chứng định lượng lời giải thích"));
  const ex = EX[best];
  if (ex) {
    out.push(H3("3.6.1. Sanity check – ngẫu nhiên hoá mô hình"));
    out.push(CAPT(`Bảng 3.3. Tương quan hạng Spearman giữa Grad-CAM của mô hình đã huấn luyện và mô hình bị ngẫu nhiên hoá dần (${ex.sanity_n} ảnh viêm phổi)`));
    out.push(TABLE(["Mô hình", "Phần bị ngẫu nhiên hoá", "ρ trung bình", "|ρ| trung bình", "Độ lệch chuẩn", "Bản đồ toàn 0 sau ReLU"],
      Object.keys(EX).flatMap((m) => Object.entries(EX[m].sanity).map(([k, v]) => [NAMES[m], k, num(v.spearman_mean, 2), num(v.spearman_abs_mean, 2), num(v.spearman_std, 2), pct(v.degenerate_fraction, 0)])),
      [1450, 1971, 1250, 1300, 1300, 1800]));
    out.push(gap());
    const absVals = Object.values(ex.sanity).map((v) => v.spearman_abs_mean);
    const allAbs = Object.values(EX).flatMap((e) => Object.values(e.sanity).map((v) => v.spearman_abs_mean));
    out.push(P(`Với ${NAMES[best]}, chỉ cần khởi tạo lại lớp phân loại cuối, tương quan giữa bản đồ mới và bản đồ gốc đã giảm xuống mức thấp (|ρ| ≈ ${num(absVals[0], 2)}), và ở mức ${num(Math.min(...absVals.slice(1)), 2)}–${num(Math.max(...absVals.slice(1)), 2)} khi ngẫu nhiên hoá sâu hơn. Trên cả hai mô hình, |ρ| nằm trong khoảng ${num(Math.min(...allAbs), 2)}–${num(Math.max(...allAbs), 2)}; giá trị cao nhất (tương quan vừa phải) xuất hiện ở DenseNet121 khi mới ngẫu nhiên hoá các lớp trên cùng, vì các khối dày đặc phía dưới vẫn giữ đặc trưng đã học. Nói cách khác, bản đồ Grad-CAM **thay đổi rõ rệt** khi mô hình mất đi tri thức đã học, nên nó phản ánh tham số của mô hình chứ không đơn thuần là ảnh cạnh hay cấu trúc sáng tối của ảnh – Grad-CAM **vượt qua** phép thử của Adebayo và cộng sự [12]. Khi ngẫu nhiên hoá toàn bộ mạng, ${pct(ex.sanity["Toàn bộ"]?.degenerate_fraction ?? 0, 0)} bản đồ sau ReLU bằng 0 hoàn toàn; vì vậy phép so sánh được thực hiện trên bản đồ thô trước ReLU để tránh kết luận sai do bản đồ suy biến.`));
    out.push(...IMG(`sanity_${best}.png`, 6.3, `Hình 3.${fig++}. Grad-CAM (bản đồ thô) khi ngẫu nhiên hoá dần các lớp của ${NAMES[best]}`));

    out.push(H3("3.6.2. Deletion test – tính trung thực"));
    out.push(CAPT(`Bảng 3.4. Mức giảm P(viêm phổi) khi che vùng Grad-CAM so với che ngẫu nhiên (${ex.deletion_n} ảnh viêm phổi)`));
    out.push(TABLE(["Mô hình", "Che", "Giảm P – vùng Grad-CAM", "Giảm P – ngẫu nhiên", "Đổi nhãn – Grad-CAM", "Đổi nhãn – ngẫu nhiên"],
      Object.keys(EX).flatMap((m) => Object.entries(EX[m].deletion).map(([k, v]) => [NAMES[m], k, num(v.drop_gradcam, 3), num(v.drop_random, 3), pct(v.flip_gradcam, 0), pct(v.flip_random, 0)])),
      [1450, 800, 1800, 1700, 1660, 1661]));
    out.push(gap());
    const d20 = ex.deletion["20%"];
    out.push(P(`Che 20% điểm ảnh có Grad-CAM cao nhất làm P(viêm phổi) giảm trung bình ${num(d20.drop_gradcam, 3)} và làm ${pct(d20.flip_gradcam, 0)} ảnh đổi nhãn sang \"bình thường\"; trong khi che cùng số điểm ảnh ngẫu nhiên hầu như không ảnh hưởng (thay đổi ${num(d20.drop_random, 3)}, không ảnh nào đổi nhãn). Vùng Grad-CAM vì vậy **quan trọng hơn rõ rệt** so với vùng ngẫu nhiên đối với quyết định của mô hình.${other && EX[other] ? ` Hiệu ứng còn mạnh hơn ở ${NAMES[other]} (giảm ${num(EX[other].deletion["20%"].drop_gradcam, 3)}, ${pct(EX[other].deletion["20%"].flip_gradcam, 0)} đổi nhãn khi che 20%; giảm ${num(EX[other].deletion["30%"].drop_gradcam, 3)} khi che 30%).` : ""} Mặt khác, mức giảm tuyệt đối còn khiêm tốn: với viêm phổi điển hình, mô hình đã rất tự tin (P ≈ 1) và bằng chứng phân bố rộng trên cả hai phổi, nên chỉ che vùng quan trọng nhất là chưa đủ để thay đổi kết luận. Kết quả này cho thấy Grad-CAM trung thực về **hướng** nhưng chỉ nêu bật phần nổi bật nhất của bằng chứng, chưa phải toàn bộ.`));
    out.push(H3("3.6.3. Phân bố không gian của bản đồ nhiệt"));
    out.push(P(`Với ${NAMES[best]}, trung bình ${pct(ex.central_energy)}${other && EX[other] ? ` (${NAMES[other]}: ${pct(EX[other].central_energy)})` : ""} tổng giá trị Grad-CAM nằm trong khung trung tâm chiếm ${pct(ex.central_area_fraction, 0)} diện tích ảnh (gấp ${num(ex.central_energy / ex.central_area_fraction, 2)} lần so với phân bố đều), tức bản đồ tập trung vào vùng lồng ngực – nơi có hai phế trường – chứ không phải viền ảnh, nơi thường chứa chữ đánh dấu hay thông tin máy chụp. Đây chỉ là chỉ báo thô vì không có mặt nạ phổi; đánh giá chính xác cần dữ liệu có chú thích vị trí tổn thương như VinDr-CXR [14].`));
  }

  // 3.7 app
  out.push(H2("3.7. Ứng dụng minh hoạ"));
  out.push(P("Ứng dụng web xây dựng bằng Streamlit (*app.py*) cho phép người dùng: (1) chọn mô hình đã huấn luyện; (2) tải lên ảnh X-quang ngực định dạng PNG/JPG; (3) nhận kết luận \"Bình thường\" hoặc \"Viêm phổi\" kèm xác suất; (4) xem bản đồ Grad-CAM chồng lên ảnh với độ đậm điều chỉnh được; (5) thay đổi ngưỡng quyết định để quan sát đánh đổi giữa độ nhạy và độ đặc hiệu. Thời gian suy luận trên CPU dưới 1 giây mỗi ảnh. Giao diện luôn hiển thị cảnh báo rằng công cụ chỉ hỗ trợ, không thay thế chẩn đoán của bác sĩ."));

  // 3.8 thảo luận chung
  out.push(H2("3.8. Thảo luận chung"));
  out.push(P("Kết quả cho thấy học chuyển giao với một CNN cỡ nhỏ, huấn luyện hoàn toàn trên CPU trong khoảng một giờ, đã đạt hiệu năng tương đương hoặc tốt hơn công trình gốc trên bộ dữ liệu Kermany. Điểm đóng góp chính của chuyên đề không nằm ở con số độ chính xác mà ở việc **kiểm chứng lời giải thích**: Grad-CAM vượt qua sanity check, vùng nó chỉ ra có ảnh hưởng thực sự đến quyết định (deletion test), và bản đồ tập trung vào vùng lồng ngực. Đồng thời, phân tích ca sai bằng Grad-CAM giúp phát hiện các yếu tố gây nhiễu (tư thế chụp, độ xuyên thấu) và hiện tượng mô hình quá tự tin."));
  out.push(P("Các hạn chế cần lưu ý gồm:"));
  out.push(B("Dữ liệu từ một trung tâm, chỉ gồm trẻ 1–5 tuổi; chưa đánh giá ngoại kiểm (external validation) trên dữ liệu người lớn hay dữ liệu Việt Nam."));
  out.push(B("Bài toán nhị phân, chưa phân biệt viêm phổi vi khuẩn/virus hay các bệnh lý khác (lao, tràn dịch, u)."));
  out.push(B("Grad-CAM có độ phân giải thấp (7×7) và không phải là phân đoạn tổn thương; chưa có đánh giá của bác sĩ chẩn đoán hình ảnh về mức độ hợp lý của bản đồ nhiệt, và chưa có mặt nạ tổn thương để tính các chỉ số định vị như IoU hay pointing game."));
  out.push(B("Xác suất đầu ra chưa được hiệu chỉnh (mô hình quá tự tin ở một số ca sai); ngưỡng quyết định phụ thuộc phân phối dữ liệu."));
  return out;
}

function chapter4(c) {
  const { M, EX, MODELS, NAMES, pct, num, H1, H2, P, B } = c;
  const best = bestModel(c);
  const bm = M[best], b5 = bm.at_0_5, ex = EX[best];
  const out = [H1("4. KẾT LUẬN VÀ ĐỀ XUẤT"), H2("4.1. Kết luận")];
  out.push(P("Chuyên đề đã xây dựng hoàn chỉnh một hệ thống chẩn đoán viêm phổi trên X-quang ngực có khả năng giải thích, với các kết quả chính sau:"));
  out.push(B(`Chuẩn bị dữ liệu đúng phương pháp: chia lại tập huấn luyện/kiểm định theo bệnh nhân, không có bệnh nhân trùng lặp; giữ nguyên tập kiểm tra gốc để so sánh công bằng.`));
  out.push(B(`Mô hình ${NAMES[best]} học chuyển giao đạt AUC ${num(bm.test_auc)} (CI 95%: ${num(bm.test_auc_ci95[0])}–${num(bm.test_auc_ci95[1])}), độ chính xác ${pct(b5.accuracy)}, độ nhạy ${pct(b5.sensitivity)}, độ đặc hiệu ${pct(b5.specificity)} và NPV ${pct(b5.npv)} trên tập kiểm tra độc lập 624 ảnh – cao hơn công trình gốc của Kermany và cộng sự về AUC, độ chính xác và độ nhạy.${MODELS.length > 1 ? ` So sánh hai kiến trúc cho thấy ResNet18 và DenseNet121 có hiệu năng tương đương (khoảng tin cậy AUC chồng lấn): ResNet18 nhỉnh hơn về AUC, DenseNet121 nhỉnh hơn về độ nhạy.` : ""}`));
  out.push(B("Tự cài đặt thành công Grad-CAM bằng PyTorch hooks; bản đồ nhiệt tập trung vào trường phổi ở các ca viêm phổi và gần như trống ở ảnh bình thường; phân tích ca sai chỉ ra ảnh hưởng của tư thế chụp, độ xuyên thấu và hiện tượng mô hình quá tự tin."));
  if (ex) out.push(B(`Kiểm chứng định lượng cho thấy Grad-CAM đáng tin ở mức nhất định: vượt qua sanity check (|ρ| ≤ ${num(Math.max(...Object.values(ex.sanity).map((v) => v.spearman_abs_mean)), 2)} sau khi ngẫu nhiên hoá), che vùng Grad-CAM làm giảm xác suất viêm phổi rõ rệt hơn che ngẫu nhiên, và ${pct(ex.central_energy, 0)} năng lượng bản đồ nằm trong vùng lồng ngực trung tâm.`));
  out.push(B("Xây dựng ứng dụng Streamlit minh hoạ quy trình dự đoán kèm giải thích, có thể dùng trong giảng dạy và làm nguyên mẫu cho công cụ hỗ trợ đọc phim."));
  out.push(H2("4.2. Những vấn đề còn tồn tại"));
  out.push(B("Chưa đánh giá trên dữ liệu ngoài (đa trung tâm, người lớn, dữ liệu bệnh viện Việt Nam), nên khả năng khái quát hoá chưa được chứng minh."));
  out.push(B(`Độ đặc hiệu (${pct(b5.specificity)}) còn thấp hơn độ nhạy; xác suất chưa được hiệu chỉnh.`));
  out.push(B("Lời giải thích chưa được bác sĩ chẩn đoán hình ảnh thẩm định, và chưa có chú thích vị trí tổn thương để đo độ chính xác định vị."));
  out.push(H2("4.3. Đề xuất nghiên cứu tiếp theo"));
  out.push(B("Ngoại kiểm trên VinDr-CXR, ChestX-ray14 hoặc dữ liệu thu thập tại bệnh viện trong nước; áp dụng kỹ thuật thích nghi miền (domain adaptation) và hiệu chỉnh ngưỡng theo từng cơ sở."));
  out.push(B("Phân đoạn vùng phổi (U-Net) trước khi phân loại để loại bỏ yếu tố gây nhiễu ngoài lồng ngực; mở rộng sang bài toán đa lớp (vi khuẩn/virus/COVID-19/lao)."));
  out.push(B("Hiệu chỉnh xác suất bằng temperature scaling; ước lượng độ bất định (Monte Carlo dropout, ensemble) để cảnh báo ca khó."));
  out.push(B("So sánh Grad-CAM với Grad-CAM++, Score-CAM, Integrated Gradients; đánh giá định vị bằng pointing game/IoU trên dữ liệu có hộp giới hạn tổn thương; tổ chức khảo sát bác sĩ đánh giá mức độ hữu ích của bản đồ nhiệt."));
  out.push(B("Tối ưu mô hình (lượng tử hoá, ONNX) để triển khai trên máy tính cấu hình thấp tại tuyến cơ sở và tích hợp vào hệ thống PACS."));
  return out;
}

module.exports = { bestModel, chapter3, chapter4 };
