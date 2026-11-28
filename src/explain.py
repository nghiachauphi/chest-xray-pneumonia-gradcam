"""Bước 4 – Giải thích bằng Grad-CAM và kiểm chứng độ tin cậy của lời giải thích.

1. Lưới hình Grad-CAM cho các ca TP / TN / FP / FN trên tập test.
2. Sanity check (Adebayo et al., 2018): ngẫu nhiên hoá trọng số mô hình dần từ trên xuống
   (lớp phân loại -> khối cuối -> ... -> toàn bộ). Grad-CAM phải thay đổi mạnh (tương quan
   hạng Spearman thấp). Nếu không đổi, heatmap chỉ phản ánh cấu trúc ảnh chứ không phản ánh
   mô hình. So sánh trên bản đồ thô (trước ReLU) vì sau ReLU bản đồ của mô hình ngẫu nhiên
   thường toàn 0.
3. Deletion test (tính trung thực – faithfulness): che 10/20/30% điểm ảnh có giá trị Grad-CAM
   cao nhất và so với che cùng số điểm ảnh ngẫu nhiên; nếu Grad-CAM đúng, xác suất viêm phổi
   giảm mạnh hơn khi che vùng Grad-CAM.
4. Tỷ lệ "năng lượng" Grad-CAM rơi vào vùng trung tâm lồng ngực (heuristic phát hiện
   mô hình học "đường tắt" – shortcut – như chữ đánh dấu, viền ảnh).

Chạy:  python src/explain.py --model resnet18
"""
import argparse
import copy
import json

import cv2

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import torch
from scipy.stats import spearmanr

from config import OUTPUTS, FIG_DIR, SEED, DISPLAY
from dataset import ChestXRay
from gradcam import GradCAM, denormalize, overlay
from model import load_checkpoint, target_layer

rng = np.random.default_rng(SEED)


def pick_cases(df, thr, k=2):
    pred = (df.prob >= thr).astype(int)
    groups = {
        "TP – viêm phổi, đoán đúng": df[(df.y == 1) & (pred == 1)].sort_values("prob", ascending=False),
        "TN – bình thường, đoán đúng": df[(df.y == 0) & (pred == 0)].sort_values("prob"),
        "FP – bình thường, đoán nhầm": df[(df.y == 0) & (pred == 1)].sort_values("prob", ascending=False),
        "FN – viêm phổi, bỏ sót": df[(df.y == 1) & (pred == 0)].sort_values("prob"),
    }
    return {g: d.head(k).index.tolist() for g, d in groups.items() if len(d)}


def cam_grid(model, layer, ds, cases, path, name, k=2):
    """Mỗi hàng là một nhóm (TP/TN/FP/FN); mỗi ca gồm cặp ảnh gốc + Grad-CAM."""
    groups = list(cases)
    fig, axes = plt.subplots(len(groups), 2 * k, figsize=(2.3 * 2 * k, 2.6 * len(groups)), squeeze=False)
    gc = GradCAM(model, layer)
    for r, g in enumerate(groups):
        for c in range(k):
            a_img, a_cam = axes[r, 2 * c], axes[r, 2 * c + 1]
            a_img.axis("off"); a_cam.axis("off")
            if c >= len(cases[g]):
                continue
            x, _ = ds[cases[g][c]]
            cam, probs, _ = gc(x[None].clone(), class_idx=1)   # luôn giải thích cho lớp "viêm phổi"
            img = denormalize(x)
            a_img.imshow(img)
            a_cam.imshow(overlay(img, cam))
            a_cam.set_title(f"P(viêm phổi) = {probs[1]:.2f}", fontsize=9)
            if c == 0:
                a_img.set_title(g, fontsize=10, loc="left", fontweight="bold")
    gc.remove()
    fig.suptitle(f"Grad-CAM ({DISPLAY.get(name, name)}) – vùng ảnh hưởng tới quyết định 'viêm phổi'", fontsize=11)
    fig.tight_layout()
    fig.savefig(path, dpi=170)
    plt.close(fig)


def showcase(model, layer, ds, idxs, path):
    """Hình 1 hàng nhiều ảnh dùng cho slide."""
    fig, axes = plt.subplots(2, len(idxs), figsize=(2.6 * len(idxs), 5.4))
    gc = GradCAM(model, layer)
    for c, i in enumerate(idxs):
        x, y = ds[i]
        cam, probs, _ = gc(x[None].clone(), class_idx=1)
        img = denormalize(x)
        axes[0, c].imshow(img)
        axes[0, c].set_title(("Viêm phổi" if y else "Bình thường") + " (thực tế)", fontsize=9)
        axes[1, c].imshow(overlay(img, cam))
        axes[1, c].set_title(f"P(viêm phổi)={probs[1]:.2f}", fontsize=9)
        for a in axes[:, c]:
            a.axis("off")
    gc.remove()
    fig.tight_layout()
    fig.savefig(path, dpi=170)
    plt.close(fig)


def hero(model, layer, ds, i, path):
    """Ảnh gốc + Grad-CAM cạnh nhau, không tiêu đề (dùng cho slide)."""
    gc = GradCAM(model, layer)
    x, _ = ds[i]
    cam, _, _ = gc(x[None].clone(), class_idx=1)
    gc.remove()
    img = denormalize(x)
    cv2.imwrite(str(path), cv2.cvtColor(np.concatenate([img, np.full((224, 8, 3), 255, np.uint8),
                                                        overlay(img, cam)], 1), cv2.COLOR_RGB2BGR))


def error_row(model, layer, ds, cases, path):
    """Một hàng: 2 FP + 2 FN (nếu có) – dùng cho slide."""
    items = [(g, i) for g in cases for i in cases[g] if g.startswith(("FP", "FN"))][:4]
    if not items:
        return
    fig, axes = plt.subplots(1, len(items), figsize=(2.7 * len(items), 3.1))
    axes = np.atleast_1d(axes)
    gc = GradCAM(model, layer)
    for a, (g, i) in zip(axes, items):
        x, _ = ds[i]
        cam, probs, _ = gc(x[None].clone(), class_idx=1)
        a.imshow(overlay(denormalize(x), cam))
        a.set_title(f"{g.split(' –')[0]}  P={probs[1]:.2f}", fontsize=10)
        a.axis("off")
    gc.remove()
    fig.tight_layout()
    fig.savefig(path, dpi=170)
    plt.close(fig)


def cams_for(model, layer, ds, idxs, relu=True):
    gc = GradCAM(model, layer)
    out = [gc(ds[i][0][None].clone(), class_idx=1, relu=relu)[0] for i in idxs]
    gc.remove()
    return out


# Ngẫu nhiên hoá dần từ trên xuống (cascading randomization – Adebayo et al., 2018)
CASCADE = {
    "resnet18": [("Lớp FC", ["fc"]), ("+ layer4", ["fc", "layer4"]),
                 ("+ layer3", ["fc", "layer4", "layer3"]), ("Toàn bộ", [""])],
    "densenet121": [("Lớp phân loại", ["classifier"]),
                    ("+ denseblock4", ["classifier", "features.denseblock4", "features.norm5"]),
                    ("+ denseblock3", ["classifier", "features.denseblock4", "features.norm5",
                                       "features.transition3", "features.denseblock3"]),
                    ("Toàn bộ", [""])],
}


def randomized_copy(model, prefixes):
    rnd = copy.deepcopy(model)
    torch.manual_seed(SEED)
    for n, m in rnd.named_modules():
        if any(n == p or n.startswith(p + ".") or p == "" for p in prefixes) and hasattr(m, "reset_parameters"):
            m.reset_parameters()
            if hasattr(m, "reset_running_stats"):
                m.reset_running_stats()
    return rnd.eval()


def sanity_check(model, name, ds, idxs):
    """So sánh bản đồ thô (trước ReLU) của mô hình đã huấn luyện với các mô hình bị ngẫu nhiên hoá dần.
    Trả về: dict giai đoạn -> (Spearman |rho| trung bình, độ lệch chuẩn, tỉ lệ bản đồ sau ReLU toàn 0)."""
    base_raw = cams_for(model, target_layer(model, name), ds, idxs, relu=False)
    stages, maps = {}, {}
    for label, prefixes in CASCADE[name]:
        rnd = randomized_copy(model, prefixes)
        raw = cams_for(rnd, target_layer(rnd, name), ds, idxs, relu=False)
        pos = cams_for(rnd, target_layer(rnd, name), ds, idxs, relu=True)
        rho = np.nan_to_num(np.array([spearmanr(a.ravel(), b.ravel()).statistic for a, b in zip(base_raw, raw)]))
        degenerate = float(np.mean([p.max() == 0 for p in pos]))
        stages[label] = dict(spearman_mean=float(np.mean(rho)), spearman_abs_mean=float(np.mean(np.abs(rho))),
                             spearman_std=float(np.std(rho)), degenerate_fraction=degenerate)
        maps[label] = raw[0]
    return stages, base_raw[0], maps


@torch.no_grad()
def p_pneu(model, x):
    x = x.to(next(model.parameters()).device)
    return torch.softmax(model(x), 1)[:, 1].cpu().numpy()


def deletion_test(model, name, ds, idxs, fracs=(0.1, 0.2, 0.3)):
    """Che k% điểm ảnh có Grad-CAM cao nhất vs k% điểm ảnh ngẫu nhiên; đo mức giảm P(viêm phổi)
    và tỉ lệ ảnh bị đổi nhãn (P < 0,5)."""
    layer = target_layer(model, name)
    cams = cams_for(model, layer, ds, idxs)
    res = {}
    for frac in fracs:
        d_cam, d_rnd, f_cam, f_rnd = [], [], [], []
        for i, cam in zip(idxs, cams):
            x = ds[i][0][None]
            p0 = p_pneu(model, x)[0]
            k = int(frac * cam.size)
            top = np.argsort(cam.ravel())[::-1][:k]
            rnd_idx = rng.choice(cam.size, k, replace=False)
            outs = []
            for sel in (top, rnd_idx):
                m = np.ones(cam.size, dtype=np.float32)
                m[sel] = 0
                m = torch.from_numpy(m.reshape(cam.shape))
                outs.append(p_pneu(model, x * m)[0])     # 0 sau chuẩn hoá = giá trị trung bình ImageNet
            d_cam.append(p0 - outs[0]); d_rnd.append(p0 - outs[1])
            f_cam.append(outs[0] < 0.5); f_rnd.append(outs[1] < 0.5)
        res[f"{int(frac * 100)}%"] = dict(drop_gradcam=float(np.mean(d_cam)), drop_random=float(np.mean(d_rnd)),
                                          flip_gradcam=float(np.mean(f_cam)), flip_random=float(np.mean(f_rnd)))
    return res


def central_energy(cams, margin=0.15):
    """Tỷ lệ tổng giá trị CAM nằm trong khung trung tâm (bỏ 15% viền mỗi phía)."""
    vals = []
    for c in cams:
        h, w = c.shape
        t, l = int(margin * h), int(margin * w)
        vals.append(c[t:h - t, l:w - l].sum() / (c.sum() + 1e-8))
    return float(np.mean(vals)), (1 - 2 * margin) ** 2


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="resnet18")
    ap.add_argument("--n", type=int, default=100, help="số ảnh dùng cho sanity/deletion test")
    args = ap.parse_args()
    name = args.model

    model, _ = load_checkpoint(OUTPUTS / f"best_{name}.pt")
    model.to("cuda" if torch.cuda.is_available() else "cpu")   # dùng GPU nếu có (Colab)
    for p in model.parameters():
        p.requires_grad_(True)
    ds = ChestXRay("test")
    df = pd.read_csv(OUTPUTS / f"test_predictions_{name}.csv")
    thr = json.loads((OUTPUTS / "metrics.json").read_text())[name]["at_0_5"]["threshold"]
    layer = target_layer(model, name)

    cases = pick_cases(df, thr)
    cam_grid(model, layer, ds, cases, FIG_DIR / f"gradcam_cases_{name}.png", name)

    # ảnh trưng bày: 3 viêm phổi (đúng) + 1 bình thường (đúng)
    show = cases.get("TP – viêm phổi, đoán đúng", [])[:1]
    tp_more = df[(df.y == 1) & (df.prob >= thr)].sample(2, random_state=SEED).index.tolist()
    tn = cases.get("TN – bình thường, đoán đúng", [])[:1]
    showcase(model, layer, ds, show + tp_more + tn, FIG_DIR / f"gradcam_showcase_{name}.png")
    hero(model, layer, ds, tp_more[0], FIG_DIR / f"hero_{name}.png")
    error_row(model, layer, ds, cases, FIG_DIR / f"errors_{name}.png")

    pneu_idx = df[df.y == 1].sample(min(args.n, (df.y == 1).sum()), random_state=SEED).index.tolist()
    stages, base0, maps = sanity_check(model, name, ds, pneu_idx[:50])
    deletion = deletion_test(model, name, ds, pneu_idx)
    ce, ce_area = central_energy(cams_for(model, layer, ds, pneu_idx))

    # hình minh hoạ sanity check (bản đồ thô đã chuẩn hoá về [0,1])
    labels = list(maps)
    fig, axes = plt.subplots(1, 2 + len(labels), figsize=(2.3 * (2 + len(labels)), 2.8))
    x0 = denormalize(ds[pneu_idx[0]][0])
    axes[0].imshow(x0); axes[0].set_title("Ảnh gốc", fontsize=9)
    axes[1].imshow(overlay(x0, base0)); axes[1].set_title("Đã huấn luyện", fontsize=9)
    for a, lab in zip(axes[2:], labels):
        a.imshow(overlay(x0, maps[lab]))
        a.set_title(f"Ngẫu nhiên: {lab}", fontsize=9)
    for a in axes:
        a.axis("off")
    fig.tight_layout()
    fig.savefig(FIG_DIR / f"sanity_{name}.png", dpi=170)
    plt.close(fig)

    res = dict(sanity=stages, sanity_n=50, deletion=deletion, deletion_n=len(pneu_idx),
               central_energy=ce, central_area_fraction=ce_area)
    (OUTPUTS / f"explain_{name}.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
