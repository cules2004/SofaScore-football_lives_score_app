"""Dự đoán các trận của mùa đang đá, chỉ cần Python, không cần cài thêm thư viện.

Đọc JSON từ stdin, in JSON ra stdout. Phần Node (services/predictionService.js) gọi file này.
Vào:  [{"id", "league", "season", "date", "home", "away", "homeGoals", "awayGoals"}], trận chưa đá thì bàn là null
Ra:   [{"id", "probs", "expectedGoals", "scores", "why"}]
"""
import json
import sys
from datetime import date
from unicodedata import normalize

from model.data import Match, load_matches
from model.poisson import PoissonModel
from model.walk import walk_forward


def check_names(matches, history):
    """Tên đội phải khớp với dữ liệu cũ, nếu không mô hình sẽ coi một đội quen thuộc là đội mới lên hạng."""
    known = {(m.league, t) for m in history for t in (m.home, m.away)}
    unknown = sorted({t for m in matches for t in (m.home, m.away) if (m.league, t) not in known})
    if len(unknown) > 3:
        raise ValueError(f"Tên đội không khớp với model/data/matches.csv: {', '.join(unknown)}")
    if unknown:
        print(f"Chưa từng thấy {', '.join(unknown)}, coi như đội mới lên hạng.", file=sys.stderr)


def prepare(rows, history):
    """rows: mọi trận của mùa đang đá, cả đã đá lẫn chưa đá. history: các trận cũ trong matches.csv.

    Trả về (các trận của những mùa trước, {trận mùa này: id})."""
    ids = {}
    for r in rows:
        home, away = normalize("NFC", r["home"]), normalize("NFC", r["away"])
        match = Match(r["league"], r["season"], date.fromisoformat(r["date"]), home, away, r["homeGoals"], r["awayGoals"])
        ids[match] = r["id"]
    check_names(ids, history)

    # Mùa đang đá lấy trọn từ `rows`, dữ liệu cũ chỉ lấy các mùa trước đó
    first_season = {}
    for m in ids:
        first_season[m.league] = min(m.season, first_season.get(m.league, m.season))
    return [m for m in history if m.season < first_season.get(m.league, 0)], ids


def predict_season(rows, history):
    past, ids = prepare(rows, history)
    return [
        {
            "id": ids[m],
            "probs": [round(x, 4) for x in p.probs],
            "expectedGoals": [round(p.home_goals, 3), round(p.away_goals, 3)],
            "scores": [
                {"home": h, "away": a, "p": round(x, 4)}
                for (h, a), x in sorted(p.scores.items(), key=lambda item: -item[1])[:4]
            ],
            "why": {side: [round(x, 3) for x in factors] for side, factors in zip(("home", "away"), p.why)},
        }
        for m, p in walk_forward(past + list(ids), PoissonModel)
        if m in ids
    ]


if __name__ == "__main__":
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        json.dump(predict_season(json.load(sys.stdin), load_matches()), sys.stdout)
    except ValueError as error:
        sys.exit(str(error))
