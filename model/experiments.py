"""Thêm từng thứ một vào mô hình, xem dự đoán tốt lên bao nhiêu.

Chỉ dùng đến mùa 2024/25. Mùa 2025/26 và 2026/27 là bài thi, không được đụng tới ở đây.

Cài thư viện: pip install -r model/requirements.txt
Chạy:         python -m model.experiments   (khoảng 1 phút)
"""
import json
import sys
from collections import Counter

import numpy as np
from catboost import CatBoostClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from model.baselines import AlwaysHome, EloModel
from model.data import RESULTS, SELECTION, TUNING, load_matches
from model.features import build_features
from model.metrics import difference, outcome, rps, summarise
from model.poisson import Params, PoissonModel
from model.walk import walk_forward

FIRST_TRAINING_SEASON = 2012  # hai mùa đầu chỉ số các đội chưa kịp ổn định nên không dùng để học
SEASONS = [*TUNING, *SELECTION]
PERIODS = {"tuning": TUNING, "selection": SELECTION, "all": SEASONS}

# Mỗi dòng chỉ thêm một thứ so với dòng trước
STEPS = [
    ("Luôn đoán đội nhà", AlwaysHome),
    ("Chỉ dùng điểm Elo", EloModel),
    (
        "Poisson: sức tấn công và phòng ngự",
        lambda: PoissonModel(Params(home_learning_rate=0, promoted_gap=0, draw_correction=0)),
    ),
    ("+ đội mới lên hạng khởi đầu thấp hơn", lambda: PoissonModel(Params(home_learning_rate=0, draw_correction=0))),
    ("+ lợi thế sân nhà thay đổi dần", lambda: PoissonModel(Params(draw_correction=0))),
    ("+ hiệu chỉnh các tỉ số thấp", PoissonModel),
]


def logistic():
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))


def catboost():
    return CatBoostClassifier(
        loss_function="MultiClass", iterations=350, depth=3, learning_rate=0.03, l2_leaf_reg=20, rsm=0.5,
        random_seed=1, verbose=0, allow_writing_files=False,
    )


def predict_by_season(rows, names, make_classifier, seasons):
    """Với mỗi mùa: học từ tất cả các mùa trước đó, rồi dự đoán cả mùa đó.

    rows: kết quả của build_features. names: tên các yếu tố đưa vào mô hình.
    Trả về xác suất của các trận thuộc `seasons`, giữ nguyên thứ tự trong rows.
    """
    x = np.array([[value for name in names for value in features[name]] for _, features in rows])
    y = np.array([outcome(m.home_goals, m.away_goals) for m, _ in rows])
    season = np.array([m.season for m, _ in rows])
    probs = np.zeros((len(rows), 3))
    for s in seasons:
        past = (season >= FIRST_TRAINING_SEASON) & (season < s)
        model = make_classifier().fit(x[past], y[past])
        probs[season == s] = model.predict_proba(x[season == s])
    return [tuple(p) for p in probs[np.isin(season, list(seasons))]]


def average(probs_a, probs_b):
    """Bản kết hợp: trung bình cộng xác suất của hai mô hình."""
    return [tuple((a + b) / 2 for a, b in zip(p, q)) for p, q in zip(probs_a, probs_b)]


def extra_factors(rows):
    return [name for name in rows[0][1] if name not in ("Poisson", "Sức tấn công, phòng ngự")]


def all_models(history, seasons):
    """Mọi mô hình đem ra so sánh. Trả về (các trận thuộc `seasons`, {tên mô hình: xác suất từng trận})."""

    def walk(make_model):
        return [p.probs for m, p in walk_forward(history, make_model) if m.season in seasons]

    rows = build_features(history)
    poisson = walk(PoissonModel)
    full = predict_by_season(rows, list(rows[0][1]), catboost, seasons)
    return [m for m, _ in rows if m.season in seasons], {
        "Luôn đoán đội nhà": walk(AlwaysHome),
        "Chỉ dùng điểm Elo": walk(EloModel),
        "Poisson": poisson,
        "CatBoost không có chỉ số của Poisson": predict_by_season(rows, extra_factors(rows), catboost, seasons),
        "CatBoost đủ mọi yếu tố": full,
        "Trung bình Poisson và CatBoost": average(poisson, full),
    }


def situations(history):
    """Mỗi trận thuộc các nhóm nào, để xem mô hình có đoán kém đi khi còn ít thông tin về một đội không."""
    teams, played, groups = {}, Counter(), {}
    for m in history:
        teams.setdefault((m.league, m.season), set()).update((m.home, m.away))
    for m in sorted(history, key=lambda m: m.date):
        pair = {m.home, m.away}
        early = min(played[m.season, team] for team in pair) < 5
        promoted = not pair <= teams.get((m.league, m.season - 1), pair)
        groups[m] = ["5 trận đầu mùa" if early else "Từ trận thứ 6"]
        groups[m].append("Có đội mới lên hạng" if promoted else "Không có đội mới lên hạng")
        if early and promoted:
            groups[m].append("Đội mới lên hạng, 5 trận đầu mùa")
        played.update((m.season, team) for team in pair)
    return groups


def report(name, matches, probs, periods, reference=None):
    """Chấm điểm trên từng giai đoạn. Nếu có `reference` thì so với nó, chênh lệch RPS âm nghĩa là tốt hơn."""
    row = {"name": name}
    for period, seasons in periods.items():
        chosen = [i for i, m in enumerate(matches) if m.season in seasons]
        results = [outcome(matches[i].home_goals, matches[i].away_goals) for i in chosen]
        row[period] = summarise([(probs[i], r) for i, r in zip(chosen, results)])
        if reference:
            row[period]["change"], row[period]["margin"] = difference(
                [rps(probs[i], r) for i, r in zip(chosen, results)],
                [rps(reference[i], r) for i, r in zip(chosen, results)],
            )
    text = f"  {name:40s} RPS " + " | ".join(f"{row[period]['rps']:.4f}" for period in periods)
    text += f"   đúng {row['all']['accuracy']:.1%}"
    if reference:
        text += f"   thay đổi {row['all']['change'] * 1e4:+7.2f} ± {row['all']['margin'] * 1e4:.2f}"
    print(text)
    return row


def write_results(name, results):
    RESULTS.mkdir(exist_ok=True)
    with open(RESULTS / name, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    history = [m for m in load_matches() if m.season <= max(SELECTION)]
    results = {}
    print("RPS: mùa 2016/17 đến 2022/23 | mùa 2023/24 và 2024/25 | tất cả")
    print("Thay đổi: RPS trên tất cả các mùa, đơn vị phần vạn, âm là tốt hơn, kèm sai số ở mức tin cậy 95%")

    print("\n1. Xây mô hình từng bước, so với dòng ngay trên")
    results["steps"], previous = [], None
    for name, make_model in STEPS:
        rows = [(m, p.probs) for m, p in walk_forward(history, make_model) if m.season in SEASONS]
        matches, probs = zip(*rows)
        results["steps"].append(report(name, matches, probs, PERIODS, previous))
        previous = probs

    print("\n2. Thêm một yếu tố vào Poisson bằng hồi quy logistic, so với chỉ dùng Poisson")
    rows = build_features(history)  # cùng thứ tự trận với phần 1
    base = predict_by_season(rows, ["Poisson"], logistic, SEASONS)
    extras = extra_factors(rows)
    results["factors"] = []
    for name, added in [(name, [name]) for name in extras] + [("Tất cả cùng lúc", extras)]:
        probs = predict_by_season(rows, ["Poisson", *added], logistic, SEASONS)
        results["factors"].append(report(name, matches, probs, PERIODS, base))

    print("\n3. Chọn mô hình, so với Poisson")
    matches, models = all_models(history, SEASONS)
    results["models"] = [report(name, matches, probs, PERIODS, models["Poisson"]) for name, probs in models.items()]

    print("\n4. Poisson theo từng mùa")
    results["seasons"] = []
    for season in SEASONS:
        rows = [(p, outcome(m.home_goals, m.away_goals)) for m, p in zip(matches, models["Poisson"]) if m.season == season]
        home_wins = sum(result == 0 for _, result in rows) / len(rows)
        results["seasons"].append({"season": season, **summarise(rows), "home_wins": home_wins})
        print(f"  {season}/{season % 100 + 1}: đúng {summarise(rows)['accuracy']:.1%}, luôn đoán đội nhà {home_wins:.1%}")

    print("\n5. Poisson ở đầu mùa và với đội mới lên hạng")
    groups, by_group = situations(history), {}
    for m, p in zip(matches, models["Poisson"]):
        for group in groups[m]:
            by_group.setdefault(group, []).append((p, outcome(m.home_goals, m.away_goals)))
    results["situations"] = [{"name": group, **summarise(rows)} for group, rows in by_group.items()]
    for row in results["situations"]:
        print(f"  {row['name']:35s} {row['matches']:6d} trận   RPS {row['rps']:.4f}   đúng {row['accuracy']:.1%}")
    write_results("experiments.json", results)


if __name__ == "__main__":
    main()
