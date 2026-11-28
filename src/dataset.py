"""Dataset + các phép biến đổi (augmentation) cho ảnh X-quang ngực."""
import pandas as pd
import torch
from PIL import Image
from torch.utils.data import Dataset, DataLoader
from torchvision import transforms as T

from config import DATA_PROC, IMG_SIZE, MEAN, STD


def get_transforms(train: bool):
    if train:
        # Không lật ngang: tim nằm bên trái là đặc trưng giải phẫu, lật sẽ tạo ảnh phi thực tế.
        return T.Compose([
            T.Grayscale(num_output_channels=3),
            T.RandomResizedCrop(IMG_SIZE, scale=(0.80, 1.0), ratio=(0.9, 1.1)),
            T.RandomAffine(degrees=10, translate=(0.05, 0.05)),
            T.ColorJitter(brightness=0.2, contrast=0.2),
            T.ToTensor(),
            T.Normalize(MEAN, STD),
        ])
    return T.Compose([
        T.Grayscale(num_output_channels=3),
        T.Resize((IMG_SIZE, IMG_SIZE)),
        T.ToTensor(),
        T.Normalize(MEAN, STD),
    ])


class ChestXRay(Dataset):
    def __init__(self, split: str, transform=None):
        meta = pd.read_csv(DATA_PROC / "metadata.csv")
        self.df = meta[meta.split == split].reset_index(drop=True)
        self.transform = transform or get_transforms(split == "train")

    def __len__(self):
        return len(self.df)

    def __getitem__(self, i):
        r = self.df.iloc[i]
        img = Image.open(r.proc_path).convert("L")
        return self.transform(img), int(r.y)


def make_loaders(batch_size=32, workers=4):
    ds = {s: ChestXRay(s) for s in ("train", "val", "test")}
    loaders = {
        s: DataLoader(d, batch_size=batch_size, shuffle=(s == "train"), num_workers=workers,
                      persistent_workers=workers > 0, pin_memory=False)
        for s, d in ds.items()
    }
    return ds, loaders


def class_weights(ds: ChestXRay) -> torch.Tensor:
    """Trọng số nghịch tần suất để bù mất cân bằng (≈ 1 NORMAL : 3 PNEUMONIA)."""
    counts = ds.df.y.value_counts().sort_index().values
    w = counts.sum() / (len(counts) * counts)
    return torch.tensor(w, dtype=torch.float32)
