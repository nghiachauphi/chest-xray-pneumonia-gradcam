"""Bước 1 – Chuẩn bị dữ liệu.

* Tìm thư mục chest_xray/{train,val,test} trong data/raw (bộ Kermany et al., 2018).
* Tập val gốc chỉ có 16 ảnh -> gộp train + val rồi chia lại 90/10,
  phân tầng theo nhãn VÀ nhóm theo bệnh nhân (tránh rò rỉ dữ liệu: cùng một
  bệnh nhân không được nằm ở cả train lẫn val).
* Tập test gốc (624 ảnh) giữ nguyên để so sánh được với các công trình khác.
* Resize về 256x256, ảnh xám, lưu PNG vào data/processed.

Chạy:  python src/prepare_data.py
"""
import re
import json
from pathlib import Path

import pandas as pd
from PIL import Image
from sklearn.model_selection import StratifiedGroupKFold
from tqdm import tqdm

from config import DATA_RAW, DATA_PROC, CLASSES, PREP_SIZE, SEED, OUTPUTS


def find_root() -> Path:
    """Bộ Kaggle có thư mục lồng nhau (chest_xray/chest_xray, __MACOSX) -> tìm thư mục hợp lệ."""
    for cand in sorted(DATA_RAW.rglob("test")):
        if "__MACOSX" in str(cand):
            continue
        parent = cand.parent
        if all((parent / s / c).exists() for s in ("train", "test") for c in CLASSES):
            return parent
    raise FileNotFoundError(f"Không tìm thấy chest_xray/{{train,test}} trong {DATA_RAW}")


def patient_id(fname: str, label: str) -> str:
    """Suy ra mã bệnh nhân từ tên file.
    PNEUMONIA: person1234_bacteria_5678.jpeg -> person1234
    NORMAL   : IM-0115-0001.jpeg / NORMAL2-IM-1427-0001.jpeg -> IM-0115 / IM-1427
    """
    m = re.match(r"(person\d+)", fname)
    if m:
        return m.group(1)
    m = re.search(r"IM-(\d+)", fname)
    if m:
        return f"IM-{m.group(1)}"
    return f"{label}-{fname}"


def collect(root: Path, splits):
    rows = []
    for s in splits:
        for c in CLASSES:
            for f in sorted((root / s / c).glob("*.jpeg")):
                sub = ""
                if c == "PNEUMONIA":
                    sub = "bacteria" if "bacteria" in f.name else ("virus" if "virus" in f.name else "")
                rows.append(dict(path=str(f), label=c, y=CLASSES.index(c),
                                 subtype=sub, patient=patient_id(f.name, c), orig_split=s))
    return pd.DataFrame(rows)


def save_resized(df: pd.DataFrame, split: str):
    out_paths = []
    for r in tqdm(df.itertuples(), total=len(df), desc=f"resize {split}"):
        dst = DATA_PROC / split / r.label / (Path(r.path).stem + ".png")
        dst.parent.mkdir(parents=True, exist_ok=True)
        if not dst.exists():
            img = Image.open(r.path).convert("L").resize((PREP_SIZE, PREP_SIZE), Image.BILINEAR)
            img.save(dst)
        out_paths.append(str(dst))
    df = df.copy()
    df["proc_path"] = out_paths
    df["split"] = split
    return df


def main():
    root = find_root()
    print("Dữ liệu gốc:", root)
    trval = collect(root, ["train", "val"])
    test = collect(root, ["test"])

    # Chia 90/10 có phân tầng + nhóm theo bệnh nhân
    sgkf = StratifiedGroupKFold(n_splits=10, shuffle=True, random_state=SEED)
    tr_idx, va_idx = next(sgkf.split(trval, trval["y"], groups=trval["patient"]))
    train, val = trval.iloc[tr_idx], trval.iloc[va_idx]
    assert not set(train.patient) & set(val.patient), "Rò rỉ bệnh nhân giữa train/val!"

    parts = [save_resized(train, "train"), save_resized(val, "val"), save_resized(test, "test")]
    meta = pd.concat(parts, ignore_index=True)
    meta.to_csv(DATA_PROC / "metadata.csv", index=False)

    stats = {s: meta[meta.split == s].label.value_counts().to_dict() for s in ("train", "val", "test")}
    stats["patients"] = {s: int(meta[meta.split == s].patient.nunique()) for s in ("train", "val", "test")}
    stats["pneumonia_subtypes_test"] = meta[(meta.split == "test") & (meta.y == 1)].subtype.value_counts().to_dict()
    (OUTPUTS / "data_stats.json").write_text(json.dumps(stats, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(stats, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
