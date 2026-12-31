"""Mô phỏng có đáng tin không? Quay lại các mùa đã xong, mô phỏng từ giữa chừng, rồi so với bảng xếp hạng thật.

Mỗi mùa của mỗi giải được mô phỏng từ ba thời điểm: khi đã đá một phần tư, một nửa và ba phần tư số vòng.
So ba cách chơi thử:
  - co_dinh:  chỉ số giữ nguyên từ lúc bắt đầu mô phỏng (cách đang dùng)
  - cap_nhat: chỉ số hai đội đổi sau từng trận chơi thử, như mô hình học sau trận thật
  - can_bang: coi mọi đội mạnh như nhau, chỉ biết bảng điểm hiện tại (mốc so sánh đơn giản)

Chọn giữa hai cách đầu bằng mùa 2016/17 đến 2022/23, rồi kiểm tra lại trên 2023/24 đến 2025/26.
Bảng xếp hạng thật được tính lại từ tỉ số trong matches.csv, nên không có điểm bị trừ và trận xử thua.
Chạy: python -m model.backtest_season   (khoảng 1 phút)
"""
import json
import random
import sys
from collections import Counter
from math import exp
from multiprocessing import Pool

from model.data import LEAGUES, RESULTS, TUNING, load_matches
from model.poisson import Params, PoissonModel
from model.simulate import draw_seasons, simulate_league
from model.table import rank, relegation_places

RUNS = 2000
SEASONS = range(2016, 2026)
SHARES = (0.25, 0.5, 0.75)
EVENTS = ("title", "top4", "relegation")
STOPPED_EARLY = {("fr", 2019)}  # Ligue 1 2019/20 dừng ở vòng 28 vì dịch
# Bằng điểm ở ranh giới xuống hạng Serie A 2022/23, Spezia thua Verona trong trận đá thêm
PLAY_OFF_LOSERS = {("it", 2022): "Spezia Calcio"}


def draw_goals(mean, rng):
    """Quay số ra số bàn: Poisson trung bình `mean`. Nhân các số ngẫu nhiên đến khi tích nhỏ hơn e^-mean."""
    limit, goals, product = exp(-mean), 0, rng.random()
    while product > limit:
        goals += 1
        product *= rng.random()
    return goals


def draw_score(home_mean, away_mean, correction, rng):
    """Quay số ra một tỉ số, có cùng hiệu chỉnh tỉ số thấp như poisson.predict_scores.

    Quay một tỉ số, giữ nó với xác suất tỉ lệ với hệ số hiệu chỉnh, không giữ thì quay lại.
    """
    factors = {
        (0, 0): 1 - home_mean * away_mean * correction,
        (1, 0): 1 + away_mean * correction,
        (0, 1): 1 + home_mean * correction,
        (1, 1): 1 - correction,
    }
    highest = max(1, *factors.values())
    while True:
        score = draw_goals(home_mean, rng), draw_goals(away_mean, rng)
        if rng.random() * highest <= factors.get(score, 1):
            return score


def draw_seasons_learning(model, fixtures, runs, rng):
    """Như simulate.draw_seasons, nhưng sau mỗi trận chơi thử thì sửa chỉ số hai đội. Lợi thế sân nhà giữ nguyên."""
    rate = model.params.learning_rate
    for _ in range(runs):
        attack, defence, drawn = model.attack.copy(), model.defence.copy(), []
        for home, away in fixtures:
            home_mean = model.home_average * attack[home] * defence[away]
            away_mean = model.away_average * attack[away] * defence[home]
            h, a = draw_score(home_mean, away_mean, model.params.draw_correction, rng)
            drawn.append((h, a))
            home_factor, away_factor = exp(rate * (h - home_mean)), exp(rate * (a - away_mean))
            attack[home] *= home_factor
            defence[away] *= home_factor
            attack[away] *= away_factor
            defence[home] *= away_factor
        yield drawn


METHODS = {
    "co_dinh": (PoissonModel, draw_seasons),
    "cap_nhat": (PoissonModel, draw_seasons_learning),
    "can_bang": (lambda: PoissonModel(Params(learning_rate=0, promoted_gap=0)), draw_seasons),
}


def final_places(matches, league, season):
    """{sự kiện: tập các đội}, tính từ tỉ số cả mùa."""
    teams = sorted({m.home for m in matches})
    points, difference, goals = Counter(), Counter(), Counter()
    for m in matches:
        points[m.home] += 3 if m.home_goals > m.away_goals else m.home_goals == m.away_goals
        points[m.away] += 3 if m.away_goals > m.home_goals else m.home_goals == m.away_goals
        difference[m.home] += m.home_goals - m.away_goals
        difference[m.away] += m.away_goals - m.home_goals
        goals[m.home] += m.home_goals
        goals[m.away] += m.away_goals
    scores = {(m.home, m.away): (m.home_goals, m.away_goals) for m in matches}
    ranking = rank(teams, points, difference, goals, scores, league, random.Random(0))
    direct, _ = relegation_places(len(teams))
    loser = PLAY_OFF_LOSERS.get((league, season))
    if loser:
        ranking.remove(loser)
        ranking.insert(len(teams) - direct, loser)
    return {"title": set(ranking[:1]), "top4": set(ranking[:4]), "relegation": set(ranking[-direct:])}


def run(task):
    league, season, method = task
    matches = [m for m in load_matches() if m.league == league and m.season <= season]
    own = [m for m in matches if m.season == season]
    teams = len({m.home for m in own})
    truth = final_places(own, league, season)
    make_model, draw = METHODS[method]
    rounds = {round(share * 2 * (teams - 1)): share for share in SHARES}
    reports = simulate_league(matches, league, rounds, RUNS, make_model=make_model, draw=draw)
    return [
        {"league": league, "season": season, "method": method, "share": rounds[r["round"]], "event": event, "team": team,
         "p": row[event], "happened": team in truth[event]}
        for r in reports for team, row in r["teams"].items() for event in EVENTS
    ]


def brier(rows):
    """Trung bình của (xác suất đã báo − chuyện xảy ra)², càng thấp càng tốt."""
    return sum((r["p"] - r["happened"]) ** 2 for r in rows) / len(rows)


def picks_right(rows):
    """Lấy đủ số đội có xác suất cao nhất cho mỗi sự kiện, đếm xem đúng bao nhiêu."""
    groups = {}
    for r in rows:
        groups.setdefault((r["league"], r["season"], r["share"], r["event"]), []).append(r)
    right = total = 0
    for group in groups.values():
        places = sum(r["happened"] for r in group)
        right += sum(r["happened"] for r in sorted(group, key=lambda r: -r["p"])[:places])
        total += places
    return right, total


def calibration(rows):
    """Gom các con số đã báo theo khoảng, bỏ phần gần như chắc chắn, rồi xem thực tế xảy ra bao nhiêu."""
    out = []
    for low, high in ((0.01, 0.1), (0.1, 0.3), (0.3, 0.5), (0.5, 0.7), (0.7, 0.9), (0.9, 0.99)):
        inside = [r for r in rows if low <= r["p"] < high]
        out.append({"from": low, "to": high, "count": len(inside),
                    "predicted": sum(r["p"] for r in inside) / len(inside),
                    "happened": sum(r["happened"] for r in inside) / len(inside)})
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    tasks = [(league, season, method) for season in SEASONS for league in LEAGUES for method in METHODS
             if (league, season) not in STOPPED_EARLY]
    with Pool() as pool:
        rows = [r for part in pool.imap_unordered(run, tasks) for r in part]

    report = {}
    for name, seasons in (("chon", TUNING), ("kiem_tra", range(2023, 2026))):
        part = [r for r in rows if r["season"] in seasons]
        print(f"\n=== {'Chọn cách làm' if name == 'chon' else 'Kiểm tra lại'}: mùa {min(seasons)} đến {max(seasons)}, "
              f"{len({(r['league'], r['season']) for r in part})} mùa giải ===")
        report[name] = {}
        for method in METHODS:
            own = [r for r in part if r["method"] == method]
            result = report[name][method] = {"brier": brier(own), "events": {}, "calibration": calibration(own)}
            print(f"{method}: Brier {result['brier']:.5f}")
            for event in EVENTS:
                for share in SHARES:
                    cell = [r for r in own if r["event"] == event and r["share"] == share]
                    right, total = picks_right(cell)
                    result["events"][f"{event} {share}"] = {"brier": brier(cell), "right": right, "total": total}
                    print(f"  {event:10} {share:.0%}  Brier {brier(cell):.4f}  đúng {right}/{total}")
            print("  báo → thật (số lần): " + "  ".join(
                f"{c['predicted']:.0%} → {c['happened']:.0%} ({c['count']})" for c in result["calibration"]))
    with open(RESULTS / "season_backtest.json", "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
