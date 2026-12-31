"""Chọn các con số của mô hình bằng cách thử.

Bắt đầu từ các giá trị "chưa biết gì", rồi chỉnh từng con số một: thử hết các giá trị ứng viên, giữ giá trị cho
RPS thấp nhất. Lặp lại đến khi không con số nào đổi nữa.

Chỉ dùng mùa 2016/17 đến 2022/23. Các mùa sau để dành kiểm tra.
Chạy: python -m model.tune   (khoảng 1 phút)
"""
import json
import sys
from dataclasses import replace
from functools import lru_cache

from model.baselines import EloModel, EloParams
from model.data import RESULTS, TUNING, load_matches
from model.metrics import outcome, rps
from model.poisson import Params, PoissonModel
from model.walk import walk_forward

# (tên, mô hình, giá trị bắt đầu, giá trị ứng viên)
MODELS = [
    (
        "Poisson",
        PoissonModel,
        Params(learning_rate=0.005, home_learning_rate=0, promoted_gap=0, draw_correction=0),
        {
            "learning_rate": [0.005, 0.009, 0.013, 0.015, 0.017, 0.019, 0.021, 0.025, 0.03],
            "home_learning_rate": [0, 0.0005, 0.001, 0.002, 0.004],
            "promoted_gap": [0, 0.1, 0.15, 0.2, 0.25, 0.3],
            "draw_correction": [0, -0.04, -0.07, -0.1, -0.13],
        },
    ),
    (
        "Elo",
        EloModel,
        EloParams(k=30, home_advantage=0, promoted=1500, slope=1.8, draw_width=0.4),
        {
            "k": [5, 10, 15, 20, 25, 30],
            "home_advantage": [0, 40, 50, 60, 70, 80],
            "promoted": [1380, 1400, 1420, 1440, 1460, 1500],
            "slope": [1.8, 2, 2.2, 2.4, 2.6, 2.8],
            "draw_width": [0.4, 0.5, 0.6, 0.7, 0.8],
        },
    ),
]


def tuning_matches():
    return [m for m in load_matches() if m.season <= max(TUNING)]


def tune(score, params, candidates):
    """score: hàm nhận bộ tham số, trả về sai số. candidates: {tên tham số: các giá trị cần thử}."""
    while True:
        before = params
        for name, values in candidates.items():
            params = min((replace(params, **{name: v}) for v in values), key=score)
        if params == before:
            return params


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    matches = tuning_matches()
    report = {}
    for name, model, start, candidates in MODELS:

        @lru_cache(maxsize=None)  # bộ tham số nào đã chấm rồi thì không chấm lại
        def score(params):
            rows = walk_forward(matches, lambda: model(params))
            scores = [rps(p.probs, outcome(m.home_goals, m.away_goals)) for m, p in rows if m.season in TUNING]
            return sum(scores) / len(scores)

        best = tune(score, start, candidates)
        print(f"\n{name}: RPS {score(start):.5f} lúc bắt đầu, {score(best):.5f} sau khi chỉnh")
        report[name] = {"start": score(start), "best": score(best), "sweeps": {}}
        for param, values in candidates.items():
            sweep = [(v, score(replace(best, **{param: v}))) for v in values]
            report[name]["sweeps"][param] = {"chosen": getattr(best, param), "rps": sweep}
            print(f"  {param}: " + "  ".join(f"{v}{'*' if v == getattr(best, param) else ''} → {s:.5f}" for v, s in sweep))
        if best != type(best)():
            print("  Khác với các con số đang dùng trong code!")

    RESULTS.mkdir(exist_ok=True)
    with open(RESULTS / "tuning.json", "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
