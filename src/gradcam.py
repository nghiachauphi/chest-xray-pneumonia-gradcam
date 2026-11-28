"""Cài đặt Grad-CAM (Selvaraju et al., 2017) từ đầu bằng PyTorch hooks.

Ý tưởng:
    A^k  : bản đồ đặc trưng thứ k của lớp tích chập cuối (kích thước h x w)
    y^c  : điểm (logit) của lớp c trước softmax
    alpha_k^c = (1/Z) * sum_{i,j} dy^c / dA^k_{ij}      (global-average-pooling của gradient)
    L^c      = ReLU( sum_k alpha_k^c * A^k )             (chỉ giữ ảnh hưởng dương)
Sau đó nội suy L^c lên kích thước ảnh và chuẩn hoá về [0, 1].
"""
import cv2
import numpy as np
import torch
import torch.nn.functional as F

from config import MEAN, STD


class GradCAM:
    def __init__(self, model: torch.nn.Module, layer: torch.nn.Module):
        self.model = model.eval()
        self.activations = None
        self.gradients = None
        self._h = layer.register_forward_hook(self._forward_hook)

    def _forward_hook(self, module, inp, out):
        self.activations = out.detach()
        out.register_hook(self._save_grad)
        # trả về bản sao để các phép ReLU in-place phía sau (DenseNet) không ghi đè activations
        return out.clone()

    def _save_grad(self, grad):
        self.gradients = grad.detach()

    def remove(self):
        self._h.remove()

    def __call__(self, x: torch.Tensor, class_idx=None, relu: bool = True):
        """x: tensor (1,3,H,W). Trả về (cam HxW trong [0,1], xác suất softmax, lớp dùng để giải thích).
        relu=False trả về bản đồ thô (trước ReLU) – dùng cho sanity check để tránh bản đồ toàn 0."""
        self.model.zero_grad(set_to_none=True)
        x = x.to(next(self.model.parameters()).device).requires_grad_(True)   # theo thiết bị của mô hình
        logits = self.model(x)
        probs = F.softmax(logits, dim=1)[0].detach()
        if class_idx is None:
            class_idx = int(probs.argmax())
        logits[0, class_idx].backward()

        A, dA = self.activations[0], self.gradients[0]          # (K,h,w)
        weights = dA.mean(dim=(1, 2))                              # alpha_k
        cam = (weights[:, None, None] * A).sum(0)                  # (h,w)
        if relu:
            cam = F.relu(cam)
        cam = F.interpolate(cam[None, None], size=x.shape[-2:], mode="bilinear", align_corners=False)[0, 0]
        cam = cam - cam.min()
        cam = cam / (cam.max() + 1e-8)
        return cam.cpu().numpy(), probs.cpu().numpy(), class_idx


def denormalize(x: torch.Tensor) -> np.ndarray:
    """Tensor đã chuẩn hoá (3,H,W) -> ảnh uint8 (H,W,3) để hiển thị."""
    img = x.detach().cpu().numpy().transpose(1, 2, 0)
    img = img * np.array(STD) + np.array(MEAN)
    return (np.clip(img, 0, 1) * 255).astype(np.uint8)


def overlay(img_rgb: np.ndarray, cam: np.ndarray, alpha: float = 0.4) -> np.ndarray:
    heat = cv2.applyColorMap((cam * 255).astype(np.uint8), cv2.COLORMAP_JET)
    heat = cv2.cvtColor(heat, cv2.COLOR_BGR2RGB)
    return (alpha * heat + (1 - alpha) * img_rgb).astype(np.uint8)
