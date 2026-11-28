"""Xây dựng mô hình CNN học chuyển giao (transfer learning) từ ImageNet."""
import torch
import torch.nn as nn
from torchvision import models


def build_model(name: str = "resnet18", num_classes: int = 2, pretrained: bool = True) -> nn.Module:
    name = name.lower()
    if name == "resnet18":
        m = models.resnet18(weights=models.ResNet18_Weights.DEFAULT if pretrained else None)
        m.fc = nn.Sequential(nn.Dropout(0.3), nn.Linear(m.fc.in_features, num_classes))
    elif name == "densenet121":   # backbone của CheXNet (Rajpurkar et al., 2017)
        m = models.densenet121(weights=models.DenseNet121_Weights.DEFAULT if pretrained else None)
        m.classifier = nn.Sequential(nn.Dropout(0.3), nn.Linear(m.classifier.in_features, num_classes))
    elif name == "efficientnet_b0":
        m = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.DEFAULT if pretrained else None)
        m.classifier[-1] = nn.Linear(m.classifier[-1].in_features, num_classes)
    else:
        raise ValueError(f"Mô hình không hỗ trợ: {name}")
    return m


def target_layer(model: nn.Module, name: str) -> nn.Module:
    """Lớp tích chập cuối cùng – nơi Grad-CAM lấy bản đồ đặc trưng."""
    name = name.lower()
    if name == "resnet18":
        return model.layer4[-1]
    if name == "densenet121":
        return model.features.norm5
    if name == "efficientnet_b0":
        return model.features[-1]
    raise ValueError(name)


def load_checkpoint(path, device="cpu"):
    ckpt = torch.load(path, map_location=device, weights_only=False)
    model = build_model(ckpt["model_name"], pretrained=False)
    model.load_state_dict(ckpt["state_dict"])
    model.eval()
    return model, ckpt
