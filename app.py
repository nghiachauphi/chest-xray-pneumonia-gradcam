"""Bước 5 – Ứng dụng demo (Streamlit): tải ảnh X-quang -> dự đoán + bản đồ Grad-CAM.

Chạy:  streamlit run app.py
Lưu ý: chỉ phục vụ học tập/nghiên cứu, KHÔNG dùng thay thế chẩn đoán của bác sĩ.
"""
import sys
from pathlib import Path

import numpy as np
import streamlit as st
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent / "src"))
from config import OUTPUTS  # noqa: E402
from dataset import get_transforms  # noqa: E402
from gradcam import GradCAM, denormalize, overlay  # noqa: E402
from model import load_checkpoint, target_layer  # noqa: E402

st.set_page_config(page_title="Chest X-ray Pneumonia + Grad-CAM", layout="wide")


@st.cache_resource
def get_model(name):
    model, ckpt = load_checkpoint(OUTPUTS / f"best_{name}.pt")
    return model, ckpt


available = [p.stem.replace("best_", "") for p in OUTPUTS.glob("best_*.pt")]
st.title("Chẩn đoán viêm phổi trên X-quang ngực có giải thích Grad-CAM")
st.caption("Công cụ hỗ trợ học tập – không thay thế chẩn đoán lâm sàng.")
if not available:
    st.error("Chưa có mô hình. Hãy chạy src/train.py trước.")
    st.stop()

name = st.sidebar.selectbox("Mô hình", available)
thr = st.sidebar.slider("Ngưỡng quyết định", 0.05, 0.95, 0.50, 0.05)
alpha = st.sidebar.slider("Độ đậm heatmap", 0.1, 0.9, 0.4, 0.05)
file = st.file_uploader("Tải ảnh X-quang ngực (PNG/JPG)", type=["png", "jpg", "jpeg"])

if file:
    model, ckpt = get_model(name)
    for p in model.parameters():
        p.requires_grad_(True)
    img = Image.open(file).convert("L")
    x = get_transforms(train=False)(img)[None]
    gc = GradCAM(model, target_layer(model, name))
    cam, probs, _ = gc(x.clone(), class_idx=1)
    gc.remove()
    p = float(probs[1])
    label = "VIÊM PHỔI" if p >= thr else "BÌNH THƯỜNG"

    c1, c2 = st.columns(2)
    base = denormalize(x[0])
    c1.image(base, caption="Ảnh đầu vào (224×224)", width="stretch")
    c2.image(overlay(base, cam, alpha), caption="Grad-CAM cho lớp 'viêm phổi'", width="stretch")
    st.metric("Kết luận của mô hình", label, f"P(viêm phổi) = {p:.3f}")
    st.progress(p)
    st.info("Vùng màu đỏ/vàng là vùng ảnh đóng góp nhiều nhất vào xác suất viêm phổi. "
            "Bác sĩ cần đối chiếu với lâm sàng – heatmap không phải là phân đoạn tổn thương.")
