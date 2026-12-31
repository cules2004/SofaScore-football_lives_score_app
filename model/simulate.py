"""Mô phỏng phần còn lại của mùa giải: chơi thử nhiều lần rồi đếm.

Một lần chơi thử:
  1. Bắt đầu từ bảng điểm hiện tại
  2. Với từng trận còn lại, quay số ra một tỉ số, theo đúng xác suất từng tỉ số mà mô hình dự đoán cho trận đó
  3. Cộng điểm, rồi xếp hạng theo luật của giải
Chơi 10.000 lần, đội nào vô địch 3.000 lần thì khả năng vô địch là 30%.

Chỉ số hai đội giữ nguyên trong lúc chơi thử. Cho chỉ số đổi sau từng trận cũng đã được thử, và không tốt hơn
(xem backtest_season.py).

Đọc JSON từ stdin, in JSON ra stdout. Phần Node (services/simulationService.js) gọi file này.
Vào:  {"matches": như predict.py, có thêm "awarded": [bàn, bàn] nếu trận bị xử thắng thua,
       "adjustments": {giải: {đội: điểm bị trừ hoặc cộng}}, "jobs": [{"league", "round"}], "runs": số lần chơi thử}
      round là null: mô phỏng từ bây giờ. round là 10: tính lại từ thời điểm sau vòng 10.
Ra:   [{"league", "round", "teams": {đội: {"title", "top4", "playoff", "relegation"}}}]
"""
import json
import os
import random
import sys
from multiprocessing import Pool
from unicodedata import normalize

from model.data import load_matches
from model.poisson import PoissonModel
from model.predict import prepare
from model.table import rank, relegation_places
from model.walk import walk_days


def draw_seasons(model, fixtures, runs, rng):
    """Quay số `runs` lần cho từng trận. Mỗi phần tử trả về là tỉ số của mọi trận trong một lần chơi thử."""
    columns = []
    for home, away in fixtures:
        scores = model.predict(home, away).scores
        columns.append(rng.choices(list(scores), weights=scores.values(), k=runs))
    return zip(*columns) if columns else [()] * runs


def play_out(model, played, fixtures, league, runs, seed, adjustments=None, draw=draw_seasons):
    """Chơi thử `fixtures` nhiều lần. played: {(đội nhà, đội khách): tỉ số}, tính vào bảng điểm.

    Trả về {đội: {"title", "top4", "playoff", "relegation"}} là tỉ lệ số lần.
    """
    rng = random.Random(seed)
    teams = sorted(model.attack)
    direct, playoff = relegation_places(len(teams))
    count = {t: {"title": 0, "top4": 0, "playoff": 0, "relegation": 0} for t in teams}

    def add(home, away, h, a, points, difference, goals):
        points[home] += 3 if h > a else h == a
        points[away] += 3 if a > h else h == a
        difference[home] += h - a
        difference[away] += a - h
        goals[home] += h
        goals[away] += a

    start = ({t: (adjustments or {}).get(t, 0) for t in teams}, dict.fromkeys(teams, 0), dict.fromkeys(teams, 0))
    for (home, away), (h, a) in played.items():
        add(home, away, h, a, *start)

    for drawn in draw(model, fixtures, runs, rng):
        points, difference, goals = (column.copy() for column in start)
        for (home, away), (h, a) in zip(fixtures, drawn):
            add(home, away, h, a, points, difference, goals)
        scores = {**played, **dict(zip(fixtures, drawn))}

        ranking = rank(teams, points, difference, goals, scores, league, rng)
        if league == "it":
            # Serie A: hai đội bằng điểm ở ngôi đầu, hoặc ở ranh giới xuống hạng, phải đá thêm. Coi như 50/50.
            for i in (0, len(teams) - direct - 1):
                if points[ranking[i]] == points[ranking[i + 1]] and rng.random() < 0.5:
                    ranking[i], ranking[i + 1] = ranking[i + 1], ranking[i]
        count[ranking[0]]["title"] += 1
        for t in ranking[:4]:
            count[t]["top4"] += 1
        for t in ranking[len(teams) - direct:]:
            count[t]["relegation"] += 1
        for t in ranking[len(teams) - direct - playoff:len(teams) - direct]:
            count[t]["playoff"] += 1
    return {t: {name: n / runs for name, n in row.items()} for t, row in count.items()}


def simulate_league(matches, league, rounds, runs, awarded=None, adjustments=None,
                    make_model=PoissonModel, draw=draw_seasons):
    """matches: mọi trận của một giải, mùa cuối là mùa cần mô phỏng. rounds: các vòng cần tính, None là bây giờ.

    "Sau vòng r" là hết ngày đầu tiên mà trung bình mỗi đội đã đá đủ r trận, vì trận hoãn làm các vòng đan vào nhau.
    Khi tính lại một vòng cũ, mô hình chỉ biết các tỉ số đến hết ngày đó.
    """
    awarded = awarded or {}
    season = max(m.season for m in matches)
    own = sorted((m for m in matches if m.season == season), key=lambda m: m.date)
    teams = len({m.home for m in own})
    waiting = sorted(r for r in rounds if r is not None)

    def play(model, known, r):
        fixtures = [(m.home, m.away) for m in own if (m.home, m.away) not in known]
        return {"league": league, "round": r, "teams": play_out(
            model, known, fixtures, league, runs, f"{league} {season} {r}", adjustments, draw)}

    known, reports, model = {}, [], None
    for today, _, model in walk_days(matches, make_model):
        if today[0].season != season:
            continue
        for m in today:
            score = awarded.get((m.home, m.away)) if m.home_goals is None else (m.home_goals, m.away_goals)
            if score:
                known[m.home, m.away] = tuple(score)
        while waiting and 2 * len(known) >= waiting[0] * teams:
            reports.append(play(model, known.copy(), waiting.pop(0)))
    if None in rounds:
        reports.append(play(model, known, None))
    return reports


def run_task(task):
    return simulate_league(*task)


def simulate(request, history):
    past, ids = prepare(request["matches"], history)
    awarded = {}
    for r in request["matches"]:
        if r.get("awarded"):
            awarded.setdefault(r["league"], {})[normalize("NFC", r["home"]), normalize("NFC", r["away"])] = r["awarded"]
    tasks = []
    for league in sorted({job["league"] for job in request["jobs"]}):
        adjustments = {normalize("NFC", t): x for t, x in request.get("adjustments", {}).get(league, {}).items()}
        tasks.append(([m for m in past + list(ids) if m.league == league], league,
                      [job["round"] for job in request["jobs"] if job["league"] == league], request["runs"],
                      awarded.get(league), adjustments))
    # Chừa lại một nửa số nhân cho server, database và trình duyệt
    with Pool(max(1, min(len(tasks), (os.cpu_count() or 2) // 2))) as pool:
        return [report for reports in pool.imap(run_task, tasks) for report in reports]


if __name__ == "__main__":
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    try:
        json.dump(simulate(json.load(sys.stdin), load_matches()), sys.stdout)
    except ValueError as error:
        sys.exit(str(error))
