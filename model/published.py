"""So với một nghiên cứu đã công bố trên cùng 5 giải: Tahir và cộng sự (2026), https://arxiv.org/abs/2612.16804

Bài báo chấm bốn mùa 2021/22 đến 2024/25: đến giữa mùa thì ngừng cập nhật, rồi dự đoán toàn bộ nửa sau của mùa.
Ở đây cho mô hình của đồ án thi đúng kiểu đó. Thước đo là Brier, thấp hơn là tốt hơn.
Bài báo không ghi rõ mốc giữa mùa, nên ở đây lấy lúc một nửa số trận đã đá. Hai trong bốn mùa này cũng đã được dùng
để chọn các con số của mô hình (tune.py), nên chỉ coi đây là so sánh gần đúng.

Chạy: python -m model.published
"""
import json
import sys

from model.data import LEAGUES, RESULTS, load_matches
from model.metrics import brier, outcome
from model.poisson import PoissonModel
from model.walk import walk_forward

SEASONS = range(2021, 2025)

# Bảng 1 của bài báo, phần nửa sau mùa giải: (mô hình gốc, thêm Elo, thêm Elo và phong độ)
PUBLISHED = {
    "en": (0.579, 0.565, 0.560),
    "es": (0.588, 0.588, 0.588),
    "de": (0.623, 0.620, 0.618),
    "it": (0.612, 0.611, 0.611),
    "fr": (0.604, 0.597, 0.596),
}


def second_half(matches):
    matches = sorted(matches, key=lambda m: m.date)
    middle = matches[len(matches) // 2 - 1].date
    return [m for m in matches if m.date > middle]


def frozen_half(history, season):
    """Dự đoán nửa sau của một mùa mà không cập nhật gì từ giữa mùa. Trả về danh sách (trận, xác suất)."""
    hidden = second_half([m for m in history if m.season == season])
    late = set(hidden)
    known = [m for m in history if m.season <= season and m not in late]
    unplayed = [m._replace(home_goals=None, away_goals=None) for m in hidden]  # giấu tỉ số
    probs = {(m.date, m.home): p.probs for m, p in walk_forward(known + unplayed, PoissonModel)}
    return [(m, probs[m.date, m.home]) for m in hidden]


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    history, results = load_matches(), []
    print("Brier nửa sau mùa giải, 2021/22 đến 2024/25. Bài báo: gốc | thêm Elo | thêm Elo và phong độ")
    for league, published in PUBLISHED.items():
        own = [m for m in history if m.league == league]
        rows = [row for season in SEASONS for row in frozen_half(own, season)]
        ours = sum(brier(probs, outcome(m.home_goals, m.away_goals)) for m, probs in rows) / len(rows)
        results.append({"league": league, "matches": len(rows), "ours": ours, "published": published})
        print(f"  {LEAGUES[league]:15s} {len(rows)} trận   đồ án {ours:.3f}   bài báo " + " | ".join(f"{b:.3f}" for b in published))
    ours = sum(r["ours"] for r in results) / 5
    published = [sum(r["published"][i] for r in results) / 5 for i in range(3)]
    print(f"  {'Trung bình':15s}             đồ án {ours:.3f}   bài báo " + " | ".join(f"{b:.3f}" for b in published))
    with open(RESULTS / "published.json", "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
