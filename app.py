"""Bước 5 – Ứng dụng demo (Streamlit): tải ảnh X-quang -> dự đoán + bản đồ Grad-CAM.

Chạy:  streamlit run app.py
Lưu ý: chỉ phục vụ học tập/nghiên cứu, KHÔNG dùng thay thế chẩn đoán của bác sĩ.
"""
import sys
import threading
from pathlib import Path

import streamlit as st
import torch
from PIL import Image

ROOT = Path(__file__).parent
sys.path.insert(0, str(ROOT / "src"))
from config import OUTPUTS, DISPLAY  # noqa: E402
from dataset import get_transforms  # noqa: E402
from gradcam import GradCAM, denormalize, overlay  # noqa: E402
from model import load_checkpoint, target_layer  # noqa: E402

st.set_page_config(page_title="Chest X-ray Pneumonia + Grad-CAM", layout="wide")
SAMPLES = ROOT / "samples"
ORDER = ["resnet18", "densenet121", "efficientnet_b0"]


@st.cache_resource
def get_model(name):
    model, ckpt = load_checkpoint(OUTPUTS / f"best_{name}.pt")
    for p in model.parameters():
        p.requires_grad_(True)
    # Mô hình được dùng chung giữa các phiên -> khoá để hook Grad-CAM của hai yêu cầu không chồng nhau
    return model, ckpt, threading.Lock()


available = sorted((p.stem.replace("best_", "") for p in OUTPUTS.glob("best_*.pt")),
                   key=lambda n: ORDER.index(n) if n in ORDER else len(ORDER))
st.title("Chẩn đoán viêm phổi trên X-quang ngực có giải thích Grad-CAM")
st.caption("Công cụ hỗ trợ học tập – không thay thế chẩn đoán lâm sàng.")
if not available:
    st.error("Chưa có mô hình. Hãy chạy src/train.py trước.")
    st.stop()

name = st.sidebar.selectbox("Mô hình", available, format_func=lambda n: DISPLAY.get(n, n))
thr = st.sidebar.slider("Ngưỡng quyết định", 0.05, 0.95, 0.50, 0.05)
alpha = st.sidebar.slider("Độ đậm heatmap", 0.1, 0.9, 0.4, 0.05)

src_mode = st.radio("Nguồn ảnh", ["Tải ảnh lên", "Dùng ảnh mẫu"], horizontal=True)
file = None
if src_mode == "Tải ảnh lên":
    file = st.file_uploader("Tải ảnh X-quang ngực (PNG/JPG)", type=["png", "jpg", "jpeg"])
else:
    samples = sorted(SAMPLES.glob("*.jp*g")) + sorted(SAMPLES.glob("*.png"))
    if samples:
        file = st.selectbox("Chọn ảnh mẫu (từ tập kiểm tra Kermany 2018)", samples, format_func=lambda p: p.stem)
    else:
        st.warning("Không tìm thấy ảnh mẫu trong thư mục samples/.")

if file:
    model, ckpt, lock = get_model(name)
    img = Image.open(file).convert("L")
    x = get_transforms(train=False)(img)[None]
    with lock:
        gc = GradCAM(model, target_layer(model, name))
        try:
            cam, probs, _ = gc(x.clone(), class_idx=1)
        finally:
            gc.remove()
    p = float(probs[1])
    label = "VIÊM PHỔI" if p >= thr else "BÌNH THƯỜNG"

    c1, c2 = st.columns(2)
    base = denormalize(x[0])
    c1.image(base, caption="Ảnh đầu vào (224×224)", width="stretch")
    c2.image(overlay(base, cam, alpha), caption="Grad-CAM cho lớp 'viêm phổi'", width="stretch")
    st.metric("Kết luận của mô hình", label, f"P(viêm phổi) = {p:.3f}", delta_color="off")
    st.progress(p)
    st.info("Vùng màu đỏ/vàng là vùng ảnh đóng góp nhiều nhất vào xác suất viêm phổi. "
            "Bác sĩ cần đối chiếu với lâm sàng – heatmap không phải là phân đoạn tổn thương.")
    st.caption(f"Mô hình {DISPLAY.get(name, name)} · epoch tốt nhất {ckpt['epoch']} · "
               f"AUC kiểm định {ckpt['val_auc']:.4f} · PyTorch {torch.__version__}")
