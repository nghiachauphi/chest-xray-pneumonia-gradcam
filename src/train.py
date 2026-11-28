"""Bước 2 – Huấn luyện (fine-tune) CNN phân loại NORMAL / PNEUMONIA.

Chạy ví dụ:
    python src/train.py --model resnet18 --epochs 8
    python src/train.py --model densenet121 --epochs 8 --bs 24
"""
import argparse
import json
import time

import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import roc_auc_score, f1_score

from config import OUTPUTS, SEED
from dataset import make_loaders, class_weights
from model import build_model


def run_epoch(model, loader, criterion, optimizer=None, device="cpu"):
    train = optimizer is not None
    model.train(train)
    total_loss, ys, ps = 0.0, [], []
    with torch.set_grad_enabled(train):
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            logits = model(x)
            loss = criterion(logits, y)
            if train:
                optimizer.zero_grad(set_to_none=True)
                loss.backward()
                optimizer.step()
            total_loss += loss.item() * len(y)
            ys.append(y.cpu().numpy())
            ps.append(torch.softmax(logits, 1)[:, 1].detach().cpu().numpy())
    ys, ps = np.concatenate(ys), np.concatenate(ps)
    return dict(loss=total_loss / len(ys), acc=float(((ps >= 0.5) == ys).mean()),
                auc=float(roc_auc_score(ys, ps)), f1=float(f1_score(ys, ps >= 0.5)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="resnet18")
    ap.add_argument("--epochs", type=int, default=8)
    ap.add_argument("--bs", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--patience", type=int, default=3)
    args = ap.parse_args()

    torch.manual_seed(SEED)
    np.random.seed(SEED)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    if device == "cpu":
        torch.set_num_threads(max(1, torch.get_num_threads()))
    print(f"Thiết bị: {device} | mô hình: {args.model}")

    ds, loaders = make_loaders(args.bs, args.workers)
    w = class_weights(ds["train"]).to(device)
    print("Số ảnh:", {k: len(v) for k, v in ds.items()}, "| class weights:", w.tolist())

    model = build_model(args.model).to(device)
    criterion = nn.CrossEntropyLoss(weight=w)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)

    ckpt_path = OUTPUTS / f"best_{args.model}.pt"
    history, best_auc, bad = [], -1.0, 0
    for ep in range(1, args.epochs + 1):
        t0 = time.time()
        tr = run_epoch(model, loaders["train"], criterion, optimizer, device)
        va = run_epoch(model, loaders["val"], criterion, None, device)
        scheduler.step()
        rec = dict(epoch=ep, lr=optimizer.param_groups[0]["lr"], time_s=round(time.time() - t0, 1),
                   **{f"train_{k}": v for k, v in tr.items()}, **{f"val_{k}": v for k, v in va.items()})
        history.append(rec)
        print(f"[{ep}/{args.epochs}] {rec['time_s']}s  train loss {tr['loss']:.4f} acc {tr['acc']:.4f} | "
              f"val loss {va['loss']:.4f} acc {va['acc']:.4f} auc {va['auc']:.4f} f1 {va['f1']:.4f}", flush=True)

        if va["auc"] > best_auc:
            best_auc, bad = va["auc"], 0
            torch.save(dict(model_name=args.model, state_dict=model.state_dict(), epoch=ep,
                            val_auc=best_auc, args=vars(args)), ckpt_path)
        else:
            bad += 1
            if bad >= args.patience:
                print("Dừng sớm (early stopping).")
                break
        (OUTPUTS / f"history_{args.model}.json").write_text(json.dumps(history, indent=2), encoding="utf-8")
    print(f"Xong. Val AUC tốt nhất = {best_auc:.4f} -> {ckpt_path}")


if __name__ == "__main__":
    main()
