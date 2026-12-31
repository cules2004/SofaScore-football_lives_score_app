"""Bài thi: chấm các mô hình trên mùa 2025/26 và đầu mùa 2026/27, sau khi đã chốt mô hình.

Không được sửa mô hình theo kết quả ở đây. Sửa rồi chấm lại thì bài thi không còn giá trị.

Chạy: python -m model.evaluate   (cần cài model/requirements.txt)
Kết quả ghi vào results/test.json và results/test_predictions.csv (mở được bằng Excel).
"""
import csv
import sys

from model.data import LEAGUES, RESULTS, TEST, load_matches
from model.experiments import all_models, report, write_results
from model.metrics import by_confidence, calibration, outcome, rps, summarise, top_pick

CHOSEN = "Poisson"


def main(seasons=TEST):
    sys.stdout.reconfigure(encoding="utf-8")
    history = [m for m in load_matches() if m.season <= max(seasons)]
    matches, models = all_models(history, seasons)
    periods = {str(s): [s] for s in seasons} | {"all": seasons}
    results = {}

    print(f"Bài thi: {len(matches)} trận. RPS: " + " | ".join(f"mùa {s}/{(s + 1) % 100}" for s in seasons) + " | tất cả")
    results["models"] = [report(name, matches, probs, periods, models[CHOSEN]) for name, probs in models.items()]

    # Từ đây chỉ nói về mô hình được chọn
    rows = [(probs, outcome(m.home_goals, m.away_goals)) for m, probs in zip(matches, models[CHOSEN])]
    print("\nTừng giải:")
    results["leagues"] = []
    for league, name in LEAGUES.items():
        own = [row for m, row in zip(matches, rows) if m.league == league]
        home_wins = sum(result == 0 for _, result in own) / len(own)
        results["leagues"].append({"league": league, **summarise(own), "home_wins": home_wins})
        print(f"  {name:15s} {len(own)} trận, đúng {summarise(own)['accuracy']:.1%}, luôn đoán đội nhà {home_wins:.1%}")

    results["calibration"] = calibration(rows)
    print("\nXác suất có đáng tin không:")
    for r in results["calibration"]:
        print(f"  báo khoảng {r['predicted']:.0%}: xảy ra {r['happened']:.0%} ({r['count']} lần)")

    results["confidence"] = by_confidence(rows)
    print("\nMức chắc chắn của mô hình:")
    for r in results["confidence"]:
        print(f"  {r['from']:.0%} đến {r['to']:.0%}: {r['count']} trận, đúng {r['accuracy']:.1%}")

    worst = sorted(zip(matches, rows), key=lambda x: -rps(*x[1]))[:10]
    results["worst"] = [{**m._asdict(), "date": m.date.isoformat(), "probs": probs} for m, (probs, _) in worst]
    print("\nĐoán sai nặng nhất:")
    for m, (probs, result) in worst[:5]:
        print(f"  {m.date} {m.home} {m.home_goals}-{m.away_goals} {m.away}: chỉ cho kết quả này {probs[result]:.0%}")

    write_results("test.json", results)
    with open(RESULTS / "test_predictions.csv", "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["league", "date", "home", "away", "home_goals", "away_goals", "p_home", "p_draw", "p_away", "correct"])
        for m, (probs, result) in zip(matches, rows):
            writer.writerow([m.league, m.date, m.home, m.away, m.home_goals, m.away_goals,
                             *(f"{p:.4f}" for p in probs), int(top_pick(probs) == result)])


if __name__ == "__main__":
    main()
