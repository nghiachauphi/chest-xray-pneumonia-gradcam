"""Sinh thêm hình minh hoạ cho báo cáo: ảnh mẫu, phân bố dữ liệu, sơ đồ quy trình, so sánh mô hình.

Chạy (sau evaluate.py):  python src/report_figures.py
"""
import json

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
import pandas as pd
from PIL import Image

from config import DATA_PROC, FIG_DIR, OUTPUTS, SEED

plt.rcParams.update({"font.size": 11, "axes.spines.top": False, "axes.spines.right": False})
TEAL, AMBER, SLATE = "#0F766E", "#B45309", "#475569"


def samples():
    meta = pd.read_csv(DATA_PROC / "metadata.csv")
    t = meta[meta.split == "train"]
    picks = [("Bình thường", t[t.y == 0].sample(2, random_state=SEED)),
             ("Viêm phổi do vi khuẩn", t[t.subtype == "bacteria"].sample(2, random_state=SEED)),
             ("Viêm phổi do virus", t[t.subtype == "virus"].sample(2, random_state=SEED))]
    fig, axes = plt.subplots(2, 3, figsize=(8.4, 5.8))
    for c, (lab, d) in enumerate(picks):
        for r, p in enumerate(d.proc_path):
            axes[r, c].imshow(Image.open(p), cmap="gray")
            axes[r, c].axis("off")
        axes[0, c].set_title(lab, fontsize=11)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "samples.png", dpi=170)
    plt.close(fig)


def distribution():
    s = json.loads((OUTPUTS / "data_stats.json").read_text(encoding="utf-8"))
    splits = ["train", "val", "test"]
    n = [s[k].get("NORMAL", 0) for k in splits]
    p = [s[k].get("PNEUMONIA", 0) for k in splits]
    fig, ax = plt.subplots(figsize=(6.4, 3.4))
    x = range(3)
    b1 = ax.bar([i - 0.2 for i in x], n, 0.4, color=SLATE, label="Bình thường")
    b2 = ax.bar([i + 0.2 for i in x], p, 0.4, color=TEAL, label="Viêm phổi")
    ax.bar_label(b1, padding=2, fontsize=10)
    ax.bar_label(b2, padding=2, fontsize=10)
    ax.set_xticks(list(x), ["Huấn luyện", "Kiểm định", "Kiểm tra"])
    ax.set_ylabel("Số ảnh")
    ax.legend(frameon=False)
    ax.set_title("Phân bố dữ liệu sau khi chia lại theo bệnh nhân", fontsize=11)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "distribution.png", dpi=200)
    plt.close(fig)


def pipeline():
    steps = [("Ảnh X-quang\nngực", "#E2E8F0"), ("Tiền xử lý\nresize 224, chuẩn hoá\ntăng cường dữ liệu", "#CCFBF1"),
             ("CNN học chuyển giao\nResNet18 / DenseNet121\n(ImageNet)", "#99F6E4"),
             ("Softmax\nP(viêm phổi)\n+ ngưỡng", "#5EEAD4"), ("Grad-CAM\nbản đồ nhiệt\nvùng quyết định", "#FDE68A"),
             ("Kiểm chứng\nsanity check\ndeletion test", "#FCD34D")]
    fig, ax = plt.subplots(figsize=(12, 1.9))
    ax.set_xlim(0, len(steps) * 2.0)
    ax.set_ylim(0, 1.0)
    ax.axis("off")
    for i, (t, c) in enumerate(steps):
        x0 = i * 2.0 + 0.05
        ax.add_patch(FancyBboxPatch((x0, 0.08), 1.7, 0.84, boxstyle="round,pad=0.02,rounding_size=0.08",
                                    fc=c, ec="#334155", lw=1))
        ax.text(x0 + 0.85, 0.5, t, ha="center", va="center", fontsize=8.8)
        if i < len(steps) - 1:
            ax.annotate("", xy=(x0 + 1.98, 0.5), xytext=(x0 + 1.77, 0.5),
                        arrowprops=dict(arrowstyle="-|>", color="#334155", lw=1.4))
    fig.tight_layout()
    fig.savefig(FIG_DIR / "pipeline.png", dpi=200)
    plt.close(fig)


if __name__ == "__main__":
    samples()
    distribution()
    pipeline()
    print("Đã tạo samples.png, distribution.png, pipeline.png")
