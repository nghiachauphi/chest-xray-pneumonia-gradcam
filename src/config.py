"""Cấu hình chung cho dự án Chẩn đoán viêm phổi trên X-quang ngực + Grad-CAM."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_RAW = ROOT / "data" / "raw"            # dữ liệu gốc tải từ Kaggle
DATA_PROC = ROOT / "data" / "processed"     # ảnh đã resize + chia lại tập
OUTPUTS = ROOT / "outputs"                   # checkpoint, số liệu, hình
FIG_DIR = OUTPUTS / "figures"

CLASSES = ["NORMAL", "PNEUMONIA"]            # nhãn 0 = bình thường, 1 = viêm phổi
PREP_SIZE = 256                               # kích thước lưu sẵn (giảm thời gian đọc ảnh)
IMG_SIZE = 224                                # kích thước đưa vào mạng
SEED = 42
DISPLAY = {"resnet18": "ResNet18", "densenet121": "DenseNet121", "efficientnet_b0": "EfficientNet-B0"}

# Chuẩn hoá theo ImageNet vì dùng trọng số tiền huấn luyện ImageNet
MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]

for p in (DATA_PROC, OUTPUTS, FIG_DIR):
    p.mkdir(parents=True, exist_ok=True)
