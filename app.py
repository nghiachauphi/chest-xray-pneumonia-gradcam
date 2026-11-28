"""Bước 5 – Ứng dụng demo (Streamlit): ảnh X-quang ngực -> dự đoán viêm phổi + bản đồ Grad-CAM.

Chạy:  streamlit run app.py
Lưu ý: chỉ phục vụ học tập/nghiên cứu, KHÔNG dùng thay thế chẩn đoán của bác sĩ.
"""
import io
import json
import sys
import threading
from pathlib import Path

import numpy as np
import streamlit as st
import torch
from PIL import Image

ROOT = Path(__file__).parent
sys.path.insert(0, str(ROOT / "src"))
from config import OUTPUTS, FIG_DIR, DISPLAY  # noqa: E402
from dataset import get_transforms  # noqa: E402
from gradcam import GradCAM, denormalize, overlay  # noqa: E402
from model import load_checkpoint, target_layer  # noqa: E402

SAMPLES = ROOT / "samples"
ORDER = ["resnet18", "densenet121", "efficientnet_b0"]
SAMPLE_NAMES = {"binhthuong_1": "Bình thường – ca 1", "binhthuong_2": "Bình thường – ca 2",
                "viemphoi_vikhuan": "Viêm phổi do vi khuẩn", "viemphoi_virus": "Viêm phổi do virus"}
GREY_ZONE = 0.15   # |P - ngưỡng| nhỏ hơn mức này -> kết quả không chắc chắn

st.set_page_config(page_title="Viêm phổi X-quang · Grad-CAM", page_icon="🫁", layout="wide")

st.markdown("""
<style>
.block-container {padding-top: 2rem; padding-bottom: 2rem; max-width: 1350px;}
h1 {font-size: 1.9rem !important; margin-bottom: 0 !important;}
.subtitle {color: #475569; margin: .2rem 0 1.2rem 0; font-size: 1rem;}
.card {border: 1px solid #E2E8F0; border-radius: 14px; padding: 1.1rem 1.25rem; background: #FFFFFF;}
.card-title {font-size: .8rem; letter-spacing: .06em; text-transform: uppercase; color: #64748B; margin-bottom: .35rem;}
.verdict {display: inline-block; font-size: 1.45rem; font-weight: 700; padding: .35rem .9rem; border-radius: 10px;}
.v-pos {background: #FEE2E2; color: #B91C1C;}
.v-neg {background: #D1FAE5; color: #047857;}
.prob {font-size: 2.6rem; font-weight: 700; color: #0F172A; line-height: 1.1; margin-top: .8rem;}
.prob small {font-size: .95rem; font-weight: 500; color: #64748B;}
.bar {position: relative; height: 12px; background: #E2E8F0; border-radius: 6px; margin: .9rem 0 .3rem 0;}
.bar-fill {position: absolute; left: 0; top: 0; bottom: 0; border-radius: 6px;}
.bar-thr {position: absolute; top: -5px; bottom: -5px; width: 3px; background: #0F172A; border-radius: 2px;}
.bar-legend {display: flex; justify-content: space-between; font-size: .78rem; color: #64748B;}
.note {font-size: .88rem; color: #334155; margin-top: .9rem; padding: .6rem .8rem; border-radius: 8px; background: #F1F5F9;}
.warn {background: #FEF3C7; color: #92400E;}
.kpi {text-align: center; border: 1px solid #E2E8F0; border-radius: 12px; padding: .7rem .3rem; background: #F8FAFC;}
.kpi b {display: block; font-size: 1.35rem; color: #0F766E;}
.kpi span {font-size: .78rem; color: #64748B;}
.img-cap {text-align: center; font-size: .85rem; color: #64748B; margin-top: -.4rem;}
.footer {font-size: .8rem; color: #94A3B8; border-top: 1px solid #E2E8F0; padding-top: .8rem; margin-top: 1.5rem;}
</style>
""", unsafe_allow_html=True)


# ---------- dữ liệu / mô hình ----------
@st.cache_resource
def get_model(name):
    model, ckpt = load_checkpoint(OUTPUTS / f"best_{name}.pt")
    for p in model.parameters():
        p.requires_grad_(True)
    # Mô hình dùng chung giữa các phiên -> khoá để hook Grad-CAM của hai yêu cầu không chồng nhau
    return model, ckpt, threading.Lock()


@st.cache_data
def load_metrics():
    f = OUTPUTS / "metrics.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}


def predict(name, img):
    model, ckpt, lock = get_model(name)
    x = get_transforms(train=False)(img)[None]
    with lock:
        gc = GradCAM(model, target_layer(model, name))
        try:
            cam, probs, _ = gc(x.clone(), class_idx=1)
        finally:
            gc.remove()
    return denormalize(x[0]), cam, float(probs[1]), ckpt


def to_png(arr):
    buf = io.BytesIO()
    Image.fromarray(arr).save(buf, format="PNG")
    return buf.getvalue()


def pct(v, d=1):
    return f"{100 * v:.{d}f}%".replace(".", ",")


available = sorted((p.stem.replace("best_", "") for p in OUTPUTS.glob("best_*.pt")),
                   key=lambda n: ORDER.index(n) if n in ORDER else len(ORDER))
metrics = load_metrics()

# ---------- sidebar ----------
with st.sidebar:
    st.markdown("### Ảnh đầu vào")
    mode = st.radio("Nguồn ảnh", ["Ảnh mẫu", "Tải ảnh lên"], horizontal=True, label_visibility="collapsed")
    source = None
    if mode == "Tải ảnh lên":
        source = st.file_uploader("Ảnh X-quang ngực thẳng (PNG/JPG)", type=["png", "jpg", "jpeg"])
    else:
        samples = sorted(SAMPLES.glob("*.jp*g")) + sorted(SAMPLES.glob("*.png"))
        if samples:
            source = st.selectbox("Ảnh mẫu từ tập kiểm tra", samples,
                                  format_func=lambda p: SAMPLE_NAMES.get(p.stem, p.stem), index=len(samples) - 1)

    st.markdown("### Mô hình")
    if available:
        name = st.selectbox("Kiến trúc CNN", available, format_func=lambda n: DISPLAY.get(n, n))
        m = metrics.get(name)
        if m:
            k1, k2, k3 = st.columns(3)
            auc_txt = f"{m['test_auc']:.3f}".replace(".", ",")
            k1.markdown(f"<div class='kpi'><b>{auc_txt}</b><span>AUC</span></div>", unsafe_allow_html=True)
            k2.markdown(f"<div class='kpi'><b>{pct(m['at_0_5']['sensitivity'], 0)}</b><span>Độ nhạy</span></div>", unsafe_allow_html=True)
            k3.markdown(f"<div class='kpi'><b>{pct(m['at_0_5']['specificity'], 0)}</b><span>Đặc hiệu</span></div>", unsafe_allow_html=True)
            st.caption("Trên tập kiểm tra 624 ảnh, ngưỡng 0,5")

    st.markdown("### Hiển thị")
    thr = st.slider("Ngưỡng quyết định", 0.05, 0.95, 0.50, 0.05,
                    help="Giảm ngưỡng → tăng độ nhạy (ít bỏ sót), đổi lại báo nhầm nhiều hơn.")
    view = st.segmented_control("Bản đồ Grad-CAM", ["Chồng lên ảnh", "Chỉ heatmap"], default="Chồng lên ảnh")
    alpha = st.slider("Độ đậm bản đồ nhiệt", 0.1, 0.9, 0.45, 0.05, disabled=view == "Chỉ heatmap")

# ---------- header ----------
st.title("Chẩn đoán viêm phổi trên X-quang ngực")
st.markdown("<div class='subtitle'>Mạng CNN học chuyển giao phân loại <b>bình thường / viêm phổi</b>, "
            "giải thích quyết định bằng <b>Grad-CAM</b>. Công cụ hỗ trợ học tập – không thay thế chẩn đoán của bác sĩ.</div>",
            unsafe_allow_html=True)

tab_pred, tab_perf, tab_about = st.tabs(["Phân tích ảnh", "Hiệu năng mô hình", "Giới thiệu"])

# ---------- tab 1: phân tích ----------
with tab_pred:
    if not available:
        st.error("Chưa có mô hình trong thư mục outputs/. Hãy chạy src/train.py trước.")
    elif source is None:
        st.info("Chọn một ảnh mẫu hoặc tải ảnh X-quang ngực thẳng lên ở thanh bên trái để bắt đầu.")
    else:
        img = Image.open(source).convert("L")
        base, cam, p, ckpt = predict(name, img)
        heat = overlay(base, cam, 1.0 if view == "Chỉ heatmap" else alpha)
        positive = p >= thr
        uncertain = abs(p - thr) < GREY_ZONE

        c1, c2, c3 = st.columns([1, 1, 1.05], gap="medium")
        with c1:
            st.image(base, width="stretch")
            st.markdown("<div class='img-cap'>Ảnh đầu vào (224×224)</div>", unsafe_allow_html=True)
        with c2:
            st.image(heat, width="stretch")
            st.markdown("<div class='img-cap'>Grad-CAM cho lớp “viêm phổi”</div>", unsafe_allow_html=True)
        with c3:
            fill = "#DC2626" if positive else "#059669"
            notes = []
            if uncertain:
                notes.append("<div class='note warn'>Xác suất gần ngưỡng quyết định – kết quả không chắc chắn, "
                             "cần bác sĩ đọc phim.</div>")
            if p < 0.05:
                notes.append("<div class='note'>Mô hình gần như không thấy dấu hiệu viêm phổi. Bản đồ nhiệt đã được "
                             "chuẩn hoá nên các điểm sáng nhỏ chủ yếu là nhiễu, không phải tổn thương.</div>")
            else:
                notes.append("<div class='note'>Vùng đỏ/vàng là nơi đóng góp nhiều nhất vào xác suất viêm phổi. "
                             "Đây là vùng mô hình chú ý, không phải ranh giới tổn thương.</div>")
            st.markdown(f"""
            <div class='card'>
              <div class='card-title'>Kết luận của mô hình</div>
              <span class='verdict {"v-pos" if positive else "v-neg"}'>{"Viêm phổi" if positive else "Bình thường"}</span>
              <div class='prob'>{pct(p)} <small>xác suất viêm phổi</small></div>
              <div class='bar'>
                <div class='bar-fill' style='width:{100 * p:.1f}%; background:{fill};'></div>
                <div class='bar-thr' style='left:calc({100 * thr:.0f}% - 1px);' title='Ngưỡng'></div>
              </div>
              <div class='bar-legend'><span>0%</span><span>ngưỡng {pct(thr, 0)}</span><span>100%</span></div>
              {''.join(notes)}
            </div>""", unsafe_allow_html=True)
            st.write("")
            st.download_button("Tải ảnh kết quả (PNG)", to_png(np.concatenate([base, heat], 1)),
                               file_name=f"gradcam_{name}.png", mime="image/png", icon=":material/download:",
                               width="stretch")
            st.caption(f"{DISPLAY.get(name, name)} · epoch {ckpt['epoch']} · AUC kiểm định "
                       f"{ckpt['val_auc']:.4f}".replace(".", ",") + f" · PyTorch {torch.__version__}")

# ---------- tab 2: hiệu năng ----------
with tab_perf:
    if metrics:
        st.markdown("#### Kết quả trên tập kiểm tra độc lập (624 ảnh: 390 viêm phổi, 234 bình thường)")
        rows = []
        for n, m in metrics.items():
            for key, lab in [("at_0_5", "0,5"), ("at_youden", f"Youden {m['at_youden']['threshold']:.2f}".replace(".", ","))]:
                r = m[key]
                rows.append({"Mô hình": DISPLAY.get(n, n), "Ngưỡng": lab,
                             "AUC (CI 95%)": f"{m['test_auc']:.3f} ({m['test_auc_ci95'][0]:.3f}–{m['test_auc_ci95'][1]:.3f})".replace(".", ","),
                             "Độ chính xác": pct(r["accuracy"]), "Độ nhạy": pct(r["sensitivity"]),
                             "Độ đặc hiệu": pct(r["specificity"]), "PPV": pct(r["precision"]), "NPV": pct(r["npv"]),
                             "Bỏ sót (FN)": r["fn"], "Báo nhầm (FP)": r["fp"]})
        st.dataframe(rows, hide_index=True, width="stretch")
        st.caption("Ngưỡng Youden được chọn trên tập kiểm định rồi áp dụng cho tập kiểm tra. "
                   "So sánh: Kermany và cs. (Cell, 2018) đạt AUC 0,968, độ chính xác 92,8% trên cùng tập kiểm tra.")
        f1, f2 = st.columns([1.6, 1], gap="large")
        if (FIG_DIR / "roc_pr.png").exists():
            f1.image(str(FIG_DIR / "roc_pr.png"), caption="Đường cong ROC và Precision–Recall", width="stretch")
        if (FIG_DIR / f"cm_{name}.png").exists():
            f2.image(str(FIG_DIR / f"cm_{name}.png"), caption=f"Ma trận nhầm lẫn – {DISPLAY.get(name, name)}", width="stretch")
    else:
        st.info("Chưa có outputs/metrics.json – hãy chạy src/evaluate.py.")

# ---------- tab 3: giới thiệu ----------
with tab_about:
    a1, a2 = st.columns([1.2, 1], gap="large")
    with a1:
        st.markdown("""
#### Quy trình
1. **Dữ liệu:** 5.856 ảnh X-quang ngực trẻ em 1–5 tuổi (Kermany và cs., *Cell* 2018), chia lại tập huấn luyện/kiểm định theo bệnh nhân.
2. **Mô hình:** ResNet18 và DenseNet121 khởi tạo từ ImageNet, tinh chỉnh toàn mạng, hàm mất mát có trọng số lớp.
3. **Giải thích:** Grad-CAM lấy gradient của điểm lớp "viêm phổi" theo bản đồ đặc trưng 7×7 của lớp tích chập cuối, tổ hợp có trọng số rồi phóng to lên ảnh.
4. **Kiểm chứng lời giải thích:** sanity check (ngẫu nhiên hoá trọng số) và deletion test (che vùng Grad-CAM).

#### Giới hạn
- Dữ liệu từ một bệnh viện, chỉ gồm trẻ nhỏ; chưa kiểm định trên người lớn hay dữ liệu bệnh viện Việt Nam.
- Mô hình chỉ phân biệt bình thường / viêm phổi, không nhận diện bệnh lý khác.
- Bản đồ Grad-CAM có độ phân giải thấp, chỉ cho biết vùng mô hình chú ý.
""")
    with a2:
        if (FIG_DIR / f"gradcam_showcase_{available[0] if available else 'resnet18'}.png").exists():
            st.image(str(FIG_DIR / f"gradcam_showcase_{available[0]}.png"),
                     caption="Ví dụ Grad-CAM trên tập kiểm tra", width="stretch")
        st.markdown("Mã nguồn: [github.com/nghiachauphi/chest-xray-pneumonia-gradcam]"
                    "(https://github.com/nghiachauphi/chest-xray-pneumonia-gradcam)")

st.markdown("<div class='footer'>Chuyên đề học phần Y tế thông minh · Chỉ dùng cho mục đích học tập và nghiên cứu, "
            "không dùng để chẩn đoán hay điều trị.</div>", unsafe_allow_html=True)
