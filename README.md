# Chẩn đoán viêm phổi trên X-quang ngực có giải thích bằng Grad-CAM

Phân loại ảnh X-quang ngực **Bình thường / Viêm phổi** bằng CNN học chuyển giao (ResNet18, DenseNet121)
và giải thích quyết định của mô hình bằng **Grad-CAM** (cài đặt từ đầu, không dùng thư viện Grad-CAM có sẵn).
Lời giải thích được kiểm chứng bằng *sanity check* (ngẫu nhiên hoá trọng số) và *deletion test*.

> Chỉ phục vụ học tập, nghiên cứu. Không dùng thay cho chẩn đoán của bác sĩ.

## Cấu trúc

```
ChestXray_GradCAM/
├─ src/
│  ├─ config.py        # đường dẫn, siêu tham số chung
│  ├─ prepare_data.py  # B1: tìm dữ liệu, chia lại train/val theo bệnh nhân, resize 256
│  ├─ dataset.py       # Dataset + augmentation, trọng số lớp
│  ├─ model.py         # ResNet18 / DenseNet121 / EfficientNet-B0 + lớp đích cho Grad-CAM
│  ├─ train.py         # B2: fine-tune, AdamW + cosine LR, early stopping theo val AUC
│  ├─ evaluate.py      # B3: chỉ số trên tập test, ngưỡng Youden, bootstrap CI, ROC/PR, ma trận nhầm lẫn
│  ├─ gradcam.py       # cài đặt Grad-CAM bằng forward/backward hooks
│  └─ explain.py       # B4: hình Grad-CAM TP/TN/FP/FN, sanity check, deletion test
├─ app.py              # B5: demo Streamlit (tải ảnh -> dự đoán + heatmap)
├─ data/               # raw/ (Kaggle) và processed/ (sinh tự động)
└─ outputs/            # checkpoint .pt, metrics.json, history, figures/
```

## Cài đặt

```bash
python -m venv .venv
.venv\Scripts\activate            # Windows  (Linux/macOS: source .venv/bin/activate)
pip install -r requirements.txt
```

**Lưu ý Windows 11 có Smart App Control bật:** SAC có thể chặn `torch_python.dll` của các bản
PyTorch mới (lỗi *"An Application Control policy has blocked this file"*). Bản `torch==2.5.1`,
`torchvision==0.20.1` (đã ghi trong requirements.txt) nạp được bình thường.

## Dữ liệu

Bộ *Chest X-Ray Images (Pneumonia)* – Kermany et al., Cell 2018 (5.856 ảnh, trẻ em 1–5 tuổi,
Trung tâm Y tế Phụ nữ và Trẻ em Quảng Châu). Tải tự động (không cần tài khoản):

```bash
python -c "import kagglehub; kagglehub.dataset_download('paultimothymooney/chest-xray-pneumonia', output_dir='data/raw')"
```

## Chạy toàn bộ pipeline

```bash
python src/prepare_data.py
python src/train.py --model resnet18    --epochs 8
python src/train.py --model densenet121 --epochs 5 --bs 24
python src/evaluate.py --models resnet18 densenet121
python src/explain.py --model resnet18
python src/explain.py --model densenet121
streamlit run app.py
```

Chạy trên CPU (Intel i5-14400, 16 luồng): khoảng 7–8 phút/epoch cho mỗi mô hình khi chạy riêng.
Có GPU CUDA thì mã tự dùng GPU.

## Chatbot hỏi–đáp (tab "Hỏi đáp" trong app)

Trợ lý trả lời câu hỏi về đề tài khi báo cáo, chạy hoàn toàn cục bộ (không Internet, không mô hình ngôn ngữ):
kho 89 chủ đề hỏi–đáp trong `knowledge/hoi_dap.json`, tìm câu gần nghĩa nhất bằng TF-IDF (gõ có dấu hay không dấu đều được),
số liệu trong câu trả lời được điền tự động từ `outputs/`. Mở thẳng tab: `http://localhost:8501/?tab=hoidap`.
Thêm câu hỏi: sửa file JSON (mỗi mục gồm `q` – các cách hỏi, `a` – câu trả lời), app tự tải lại.

## Chạy trên Google Colab

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/nghiachauphi/chest-xray-pneumonia-gradcam/blob/main/ChestXray_GradCAM_Colab.ipynb)

Notebook `ChestXray_GradCAM_Colab.ipynb` chạy toàn bộ quy trình (tải dữ liệu → huấn luyện → đánh giá → Grad-CAM → thử ảnh của bạn).
Chọn *Runtime → Change runtime type → T4 GPU* trước khi chạy; toàn bộ mất khoảng 30–45 phút.
Đặt `TRAIN = False` trong notebook để dùng checkpoint có sẵn và bỏ qua huấn luyện.

## Deploy lên Streamlit Community Cloud

1. Vào https://share.streamlit.io → **Create app** → chọn repo này, nhánh `main`.
2. **Main file path:** `app.py`
3. **Advanced settings → Python version:** để mặc định hoặc chọn 3.12 – requirements.txt tự chọn bản torch phù hợp (Windows dùng 2.5.1, Linux dùng bản CPU mới).
4. Bấm **Deploy**. `requirements.txt` đã dùng bản PyTorch chỉ CPU nên dung lượng cài đặt nhỏ.

App có sẵn 4 ảnh mẫu trong `samples/` (chọn "Dùng ảnh mẫu") để thử mà không cần tải ảnh lên.

## Kết quả (tập kiểm tra gốc 624 ảnh, ngưỡng 0,5)

| Mô hình | AUC (CI 95%) | Acc | Độ nhạy | Độ đặc hiệu | F1 |
|---|---|---|---|---|---|
| ResNet18 | 0,991 (0,982–0,997) | 94,6% | 98,7% | 87,6% | 0,958 |
| DenseNet121 | 0,987 (0,977–0,994) | 94,7% | 99,2% | 87,2% | 0,959 |

Kiểm chứng Grad-CAM: sanity check |ρ| = 0,17–0,41 sau khi ngẫu nhiên hoá trọng số (vượt qua);
che 20% vùng Grad-CAM làm P(viêm phổi) giảm 0,09 (ResNet18) / 0,12 (DenseNet121), che ngẫu nhiên gần như không đổi.
Số liệu đầy đủ: `outputs/metrics.json`, `outputs/explain_*.json`; hình: `outputs/figures/`.
