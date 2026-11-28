"""Chatbot hỏi–đáp cục bộ cho buổi báo cáo (không cần Internet, không dùng mô hình ngôn ngữ).

* Kho câu hỏi–đáp: knowledge/hoi_dap.json (mỗi mục gồm nhiều cách hỏi "q" và một câu trả lời "a").
* Câu trả lời có thể chứa biến {r18_auc}, {dn_sens}, ... được điền từ số liệu thật trong outputs/.
* Tìm kiếm: TF-IDF trên n-gram ký tự (chịu được lỗi gõ) + n-gram từ, sau khi bỏ dấu tiếng Việt,
  nên gõ có dấu hay không dấu đều tìm được.

Thêm câu hỏi mới: sửa knowledge/hoi_dap.json rồi tải lại ứng dụng.
"""
import json
import re
import unicodedata
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

ROOT = Path(__file__).resolve().parents[1]
KB_PATH = ROOT / "knowledge" / "hoi_dap.json"
OUTPUTS = ROOT / "outputs"
PREFIX = {"resnet18": "r18", "densenet121": "dn"}


def normalize(text: str) -> str:
    """Chữ thường, bỏ dấu tiếng Việt, bỏ ký tự đặc biệt."""
    text = text.lower().replace("đ", "d")
    text = "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]+", " ", text).strip()


def _pct(v, d=1):
    return f"{100 * v:.{d}f}%".replace(".", ",")


def _num(v, d=3):
    return f"{v:.{d}f}".replace(".", ",")


def build_context(outputs: Path = OUTPUTS) -> dict:
    """Biến số liệu dùng trong câu trả lời, lấy từ metrics.json, explain_*.json, data_stats.json."""
    ctx = {}
    f = outputs / "metrics.json"
    if f.exists():
        for name, m in json.loads(f.read_text(encoding="utf-8")).items():
            p = PREFIX.get(name, name)
            a, y = m["at_0_5"], m["at_youden"]
            ctx.update({
                f"{p}_auc": _num(m["test_auc"]), f"{p}_ci_lo": _num(m["test_auc_ci95"][0]),
                f"{p}_ci_hi": _num(m["test_auc_ci95"][1]), f"{p}_prauc": _num(m["test_pr_auc"]),
                f"{p}_val_auc": _num(m["val_auc"], 4), f"{p}_epoch": m["best_epoch"],
                f"{p}_acc": _pct(a["accuracy"]), f"{p}_sens": _pct(a["sensitivity"]), f"{p}_spec": _pct(a["specificity"]),
                f"{p}_ppv": _pct(a["precision"]), f"{p}_npv": _pct(a["npv"]), f"{p}_f1": _num(a["f1"]),
                f"{p}_fn": a["fn"], f"{p}_fp": a["fp"], f"{p}_tp": a["tp"], f"{p}_tn": a["tn"],
                f"{p}_yfn": y["fn"], f"{p}_yfp": y["fp"],
                f"{p}_ythr": _num(y["threshold"], 2), f"{p}_ysens": _pct(y["sensitivity"]), f"{p}_yspec": _pct(y["specificity"]),
                f"{p}_bac": _pct(m["sens_by_subtype"]["bacteria"]), f"{p}_vir": _pct(m["sens_by_subtype"]["virus"]),
            })
    for name, p in PREFIX.items():
        f = outputs / f"explain_{name}.json"
        if f.exists():
            e = json.loads(f.read_text(encoding="utf-8"))
            absr = [v["spearman_abs_mean"] for v in e["sanity"].values()]
            d20 = e["deletion"]["20%"]
            ctx.update({f"{p}_san_lo": _num(min(absr), 2), f"{p}_san_hi": _num(max(absr), 2),
                        f"{p}_del20": _num(d20["drop_gradcam"]), f"{p}_delr20": _num(d20["drop_random"]),
                        f"{p}_flip20": _pct(d20["flip_gradcam"], 0), f"{p}_central": _pct(e["central_energy"])})
    f = outputs / "data_stats.json"
    if f.exists():
        s = json.loads(f.read_text(encoding="utf-8"))
        vn = lambda n: f"{n:,}".replace(",", ".")
        ctx.update({f"n_{k}": vn(sum(s[k].values())) for k in ("train", "val", "test")})
        ctx.update({"train_norm": vn(s["train"]["NORMAL"]), "train_pneu": vn(s["train"]["PNEUMONIA"]),
                    "test_norm": vn(s["test"]["NORMAL"]), "test_pneu": vn(s["test"]["PNEUMONIA"])})
    return ctx


def fill(text: str, ctx: dict) -> str:
    """Thay {bien} bằng số liệu; giữ nguyên ngoặc nhọn không phải biến (ví dụ trong công thức)."""
    return re.sub(r"\{([a-z0-9_]+)\}", lambda m: str(ctx.get(m.group(1), m.group(0))), text)


class QABot:
    def __init__(self, kb_path: Path = KB_PATH, outputs: Path = OUTPUTS):
        self.items = json.loads(Path(kb_path).read_text(encoding="utf-8"))
        ctx = build_context(outputs)
        for it in self.items:
            it["answer"] = fill(it["a"], ctx)
        # mỗi cách hỏi là một "tài liệu"; thêm phần đầu câu trả lời để tăng độ phủ từ khoá
        self.doc_item, docs = [], []
        for i, it in enumerate(self.items):
            for q in it["q"]:
                docs.append(normalize(q))
                self.doc_item.append(i)
            docs.append(normalize(" ".join(it["q"]) + " " + it["a"][:300]))
            self.doc_item.append(i)
        self.doc_item = np.array(self.doc_item)
        self.v_char = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), sublinear_tf=True)
        self.v_word = TfidfVectorizer(analyzer="word", ngram_range=(1, 2), sublinear_tf=True)
        self.X_char = self.v_char.fit_transform(docs)
        self.X_word = self.v_word.fit_transform(docs)

    def _scores(self, query: str) -> np.ndarray:
        q = normalize(query)
        s = 0.5 * (self.X_char @ self.v_char.transform([q]).T).toarray().ravel() \
            + 0.5 * (self.X_word @ self.v_word.transform([q]).T).toarray().ravel()
        best = np.zeros(len(self.items))
        np.maximum.at(best, self.doc_item, s)      # điểm của mục = điểm cao nhất trong các cách hỏi
        return best

    def ask(self, query: str, k: int = 3) -> dict:
        """Trả về câu trả lời tốt nhất, độ khớp (0–1) và các câu hỏi liên quan."""
        if not normalize(query):
            return {"answer": None, "score": 0.0, "matched": None, "related": []}
        s = self._scores(query)
        order = np.argsort(-s)
        top = order[0]
        return {
            "answer": self.items[top]["answer"],
            "matched": self.items[top]["q"][0],
            "score": float(s[top]),
            "related": [self.items[i]["q"][0] for i in order[1:k + 1] if s[i] > 0.1],
            "id": self.items[top]["id"],
        }

    def suggestions(self, n: int = 8) -> list:
        return [it["q"][0] for it in self.items[:n]]
