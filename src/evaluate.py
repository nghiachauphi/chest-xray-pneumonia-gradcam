"""Bước 3 – Đánh giá trên tập test độc lập (624 ảnh) + vẽ biểu đồ.

* Ngưỡng mặc định 0.5 và ngưỡng tối ưu Youden (chọn trên tập VAL, không nhìn test).
* Chỉ số: Accuracy, Sensitivity (Recall), Specificity, Precision (PPV), NPV, F1, ROC-AUC, PR-AUC.
* Khoảng tin cậy 95% cho AUC bằng bootstrap (1000 lần).

Chạy:  python src/evaluate.py --models resnet18 densenet121
"""
import argparse
import json

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import torch
from sklearn.metrics import (roc_auc_score, roc_curve, confusion_matrix, average_precision_score,
                             precision_recall_curve)
from torch.utils.data import DataLoader

from config import OUTPUTS, FIG_DIR, SEED, DISPLAY
from dataset import ChestXRay
from model import load_checkpoint

plt.rcParams.update({"font.size": 11, "axes.spines.top": False, "axes.spines.right": False})
COLORS = {"resnet18": "#0F766E", "densenet121": "#B45309", "efficientnet_b0": "#6D28D9"}


@torch.no_grad()
def predict(model, split):
    device = next(model.parameters()).device
    ds = ChestXRay(split)
    dl = DataLoader(ds, batch_size=64, shuffle=False, num_workers=2)
    ps = [torch.softmax(model(x.to(device)), 1)[:, 1].cpu().numpy() for x, _ in dl]
    return ds.df.y.values, np.concatenate(ps), ds.df


def metrics_at(y, p, thr):
    pred = (p >= thr).astype(int)
    tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    sens, spec = tp / (tp + fn), tn / (tn + fp)
    prec, npv = tp / max(tp + fp, 1), tn / max(tn + fn, 1)
    return dict(threshold=float(thr), accuracy=float((tp + tn) / len(y)), sensitivity=float(sens),
                specificity=float(spec), precision=float(prec), npv=float(npv),
                f1=float(2 * prec * sens / (prec + sens)), tp=int(tp), tn=int(tn), fp=int(fp), fn=int(fn))


def bootstrap_auc(y, p, n=1000):
    rng = np.random.default_rng(SEED)
    aucs = []
    for _ in range(n):
        idx = rng.integers(0, len(y), len(y))
        if len(np.unique(y[idx])) < 2:
            continue
        aucs.append(roc_auc_score(y[idx], p[idx]))
    return [float(np.percentile(aucs, 2.5)), float(np.percentile(aucs, 97.5))]


def plot_cm(cm, title, path):
    fig, ax = plt.subplots(figsize=(4.2, 3.8))
    ax.imshow(cm, cmap="Greens")
    for i in range(2):
        for j in range(2):
            ax.text(j, i, f"{cm[i, j]}", ha="center", va="center", fontsize=16,
                    color="white" if cm[i, j] > cm.max() / 2 else "black")
    ax.set_xticks([0, 1], ["Bình thường", "Viêm phổi"])
    ax.set_yticks([0, 1], ["Bình thường", "Viêm phổi"])
    ax.set_xlabel("Dự đoán")
    ax.set_ylabel("Thực tế")
    ax.set_title(title, fontsize=11)
    for s in ax.spines.values():
        s.set_visible(False)
    fig.tight_layout()
    fig.savefig(path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def plot_history(name):
    hp = OUTPUTS / f"history_{name}.json"
    if not hp.exists():
        return
    h = pd.DataFrame(json.loads(hp.read_text(encoding="utf-8")))
    fig, axes = plt.subplots(1, 2, figsize=(9, 3.4))
    axes[0].plot(h.epoch, h.train_loss, "-o", color="#64748B", label="Train")
    axes[0].plot(h.epoch, h.val_loss, "-o", color=COLORS.get(name, "C0"), label="Validation")
    axes[0].set_title("Hàm mất mát (loss)")
    axes[1].plot(h.epoch, h.train_acc, "-o", color="#64748B", label="Train acc")
    axes[1].plot(h.epoch, h.val_acc, "-o", color=COLORS.get(name, "C0"), label="Val acc")
    axes[1].plot(h.epoch, h.val_auc, "--s", color=COLORS.get(name, "C0"), alpha=.6, label="Val AUC")
    axes[1].set_title("Độ chính xác / AUC")
    for a in axes:
        a.set_xlabel("Epoch")
        a.legend(frameon=False)
        a.grid(alpha=.25)
    fig.suptitle(f"Quá trình huấn luyện – {DISPLAY.get(name, name)}", fontsize=12)
    fig.tight_layout()
    fig.savefig(FIG_DIR / f"history_{name}.png", dpi=200)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", nargs="+", default=["resnet18"])
    args = ap.parse_args()

    results, curves = {}, {}
    for name in args.models:
        model, ckpt = load_checkpoint(OUTPUTS / f"best_{name}.pt")
        model.to("cuda" if torch.cuda.is_available() else "cpu")
        yv, pv, _ = predict(model, "val")
        yt, pt, df = predict(model, "test")

        fpr_v, tpr_v, thr_v = roc_curve(yv, pv)
        youden = float(thr_v[np.argmax(tpr_v - fpr_v)])
        res = dict(best_epoch=ckpt["epoch"], val_auc=float(roc_auc_score(yv, pv)),
                   test_auc=float(roc_auc_score(yt, pt)), test_auc_ci95=bootstrap_auc(yt, pt),
                   test_pr_auc=float(average_precision_score(yt, pt)),
                   at_0_5=metrics_at(yt, pt, 0.5), at_youden=metrics_at(yt, pt, youden))
        # độ nhạy theo phân nhóm viêm phổi (vi khuẩn / virus)
        pred = pt >= 0.5
        res["sens_by_subtype"] = {s: float(pred[(df.subtype == s).values].mean())
                                  for s in ("bacteria", "virus")}
        results[name] = res
        curves[name] = (yt, pt)
        df = df.assign(prob=pt)
        df.to_csv(OUTPUTS / f"test_predictions_{name}.csv", index=False)

        cm = np.array([[res["at_0_5"]["tn"], res["at_0_5"]["fp"]], [res["at_0_5"]["fn"], res["at_0_5"]["tp"]]])
        plot_cm(cm, f"{DISPLAY.get(name, name)} – ngưỡng 0,5", FIG_DIR / f"cm_{name}.png")
        cm = np.array([[res["at_youden"]["tn"], res["at_youden"]["fp"]],
                       [res["at_youden"]["fn"], res["at_youden"]["tp"]]])
        plot_cm(cm, f"{DISPLAY.get(name, name)} – ngưỡng Youden {youden:.2f}".replace(".", ","), FIG_DIR / f"cm_{name}_youden.png")
        plot_history(name)
        print(name, json.dumps(res, indent=2))

    # ROC + PR so sánh
    fig, axes = plt.subplots(1, 2, figsize=(9, 3.8))
    for name, (y, p) in curves.items():
        f, t, _ = roc_curve(y, p)
        axes[0].plot(f, t, color=COLORS.get(name), lw=2, label=f"{DISPLAY.get(name, name)} (AUC={results[name]['test_auc']:.3f})")
        pr, rc, _ = precision_recall_curve(y, p)
        axes[1].plot(rc, pr, color=COLORS.get(name), lw=2,
                     label=f"{DISPLAY.get(name, name)} (AP={results[name]['test_pr_auc']:.3f})")
    axes[0].plot([0, 1], [0, 1], ":", color="gray")
    axes[0].set(xlabel="1 − Specificity (FPR)", ylabel="Sensitivity (TPR)", title="Đường cong ROC – tập test")
    axes[1].set(xlabel="Recall", ylabel="Precision", title="Đường cong Precision–Recall")
    for a in axes:
        a.legend(frameon=False, loc="lower right" if a is axes[0] else "lower left")
        a.grid(alpha=.25)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "roc_pr.png", dpi=200)
    plt.close(fig)

    (OUTPUTS / "metrics.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("Đã lưu outputs/metrics.json và hình trong outputs/figures/")


if __name__ == "__main__":
    main()
