"""Các thông tin có trước mỗi trận, để thử xem yếu tố nào giúp dự đoán tốt hơn.

Yếu tố có một con số là hiệu "đội nhà trừ đội khách": số dương nghĩa là nghiêng về đội nhà.
Muốn thử một yếu tố mới thì thêm một dòng vào Features.predict.
"""
from collections import defaultdict
from math import log
from typing import NamedTuple

from model.baselines import EloModel
from model.poisson import PoissonModel
from model.walk import walk_forward

AVERAGE_POINTS = 1.37  # số điểm trung bình mỗi trận của một đội, dùng khi đội chưa đá trận nào
PROMOTED_POINTS = 30  # đội mới lên hạng không có điểm mùa trước, coi như vừa đủ rớt hạng


class Game(NamedTuple):
    """Một trận đã đá, nhìn từ phía một đội."""

    opponent: str
    at_home: bool
    points: int
    goal_difference: int


def mean(values, default=0):
    values = list(values)
    return sum(values) / len(values) if values else default


def form(games):
    return mean((g.points for g in games[-5:]), AVERAGE_POINTS)


def streak(games):
    """+3 là vừa thắng ba trận liền, -2 là vừa thua hai trận liền, 0 là trận gần nhất hòa."""
    count = 0
    for g in reversed(games):
        if g.points == 1 or g.points != games[-1].points:
            break
        count += 1
    return count if games and games[-1].points == 3 else -count


def head_to_head(games, opponent):
    """Số trận thắng trừ số trận thua trong 5 lần gặp gần nhất."""
    meetings = [g for g in games if g.opponent == opponent][-5:]
    return sum((g.points == 3) - (g.points == 0) for g in meetings)


class Features:
    """Có cách dùng y hệt một mô hình, nhưng thay vì dự đoán thì ghi lại thông tin biết trước trận.
    Nhờ vậy nó cũng đi qua walk_forward, tức là cũng không thể nhìn trước kết quả."""

    def __init__(self):
        self.poisson, self.elo = PoissonModel(), EloModel()
        self.games, self.points, self.last_points = {}, {}, {}

    def start_season(self, teams):
        self.poisson.start_season(teams)
        self.elo.start_season(teams)
        self.games = {t: self.games.get(t, []) for t in teams}
        self.last_points = {t: self.points.get(t, PROMOTED_POINTS) for t in teams}
        self.points = {t: 0 for t in teams}

    def predict(self, home, away):
        win, draw, lose = self.poisson.predict(home, away).probs
        attack, defence, elo = self.poisson.attack, self.poisson.defence, self.elo.ratings
        h, a = self.games[home], self.games[away]
        return {
            "Poisson": [log(win / draw), log(lose / draw)],
            "Sức tấn công, phòng ngự": [attack[home], defence[home], attack[away], defence[away]],
            "Điểm Elo": [elo[home] - elo[away]],
            "Điểm 5 trận gần nhất": [form(h) - form(a)],
            "Hiệu số 5 trận gần nhất": [mean(g.goal_difference for g in h[-5:]) - mean(g.goal_difference for g in a[-5:])],
            "Phong độ sân nhà, sân khách": [form([g for g in h if g.at_home]) - form([g for g in a if not g.at_home])],
            "Chuỗi thắng, thua": [streak(h) - streak(a)],
            "Đối đầu 5 lần gần nhất": [head_to_head(h, away)],
            "Điểm trên bảng xếp hạng": [self.points[home] - self.points[away]],
            "Điểm mùa trước": [self.last_points[home] - self.last_points[away]],
        }

    def update(self, results):
        self.poisson.update(results)
        self.elo.update(results)
        for home, away, home_goals, away_goals in results:
            difference = home_goals - away_goals
            for team, opponent, at_home, d in ((home, away, True, difference), (away, home, False, -difference)):
                points = 3 if d > 0 else 1 if d == 0 else 0
                self.games[team].append(Game(opponent, at_home, points, d))
                self.points[team] += points


def rest_and_congestion(matches):
    """Số ngày nghỉ và số trận trong 21 ngày trước đó của (đội nhà, đội khách). Tính từ lịch thi đấu, thứ biết trước.

    Nguồn dữ liệu chỉ có trận trong giải, nên không thấy được các trận cúp giữa tuần.
    """
    played, result = defaultdict(list), {}
    for m in sorted(matches, key=lambda m: m.date):
        ago = [[(m.date - day).days for day in played[t]] for t in (m.home, m.away)]
        result[m] = ([min(days + [14]) for days in ago], [sum(d <= 21 for d in days) for days in ago])
        played[m.home].append(m.date)
        played[m.away].append(m.date)
    return result


def build_features(matches):
    """Trả về danh sách (trận, {tên yếu tố: các con số})."""
    schedule = rest_and_congestion(matches)
    rows = walk_forward(matches, Features)
    for m, x in rows:
        x["Số ngày nghỉ"], x["Số trận trong 21 ngày"] = schedule[m]
    return rows
