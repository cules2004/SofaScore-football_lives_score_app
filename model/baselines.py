"""Hai mốc so sánh đơn giản. Mô hình chính phải hơn được cả hai thì mới đáng dùng."""
from dataclasses import dataclass
from math import exp


@dataclass
class Prediction:
    probs: tuple  # (đội nhà thắng, hòa, đội khách thắng)


class AlwaysHome:
    """Trận nào cũng đoán đội nhà, với xác suất bằng tỉ lệ thắng, hòa, thua trung bình của mùa 2016/17 đến 2022/23."""

    def start_season(self, teams):
        pass

    def predict(self, home, away):
        return Prediction((0.44, 0.25, 0.31))

    def update(self, results):
        pass


def expected_score(rating_a, rating_b):
    """Kết quả kỳ vọng của A theo công thức Elo, trong đó thắng tính 1, hòa 0,5, thua 0."""
    return 1 / (1 + 10 ** ((rating_b - rating_a) / 400))


@dataclass(frozen=True)
class EloParams:
    """Các con số được chọn trên mùa 2016/17 đến 2022/23 (xem tune.py)."""

    k: float = 15  # mỗi trận điểm đổi nhiều nhất 15
    home_advantage: float = 60  # đá sân nhà được tính như mạnh hơn 60 điểm
    promoted: float = 1420  # đội mới lên hạng bắt đầu thấp hơn mức trung bình 1500
    slope: float = 2.4  # hai số cuối dùng để đổi chênh lệch điểm ra ba xác suất
    draw_width: float = 0.6


class EloModel:
    """Chỉ dùng điểm Elo, tính từ thắng, hòa, thua mà không nhìn số bàn."""

    def __init__(self, params=EloParams()):
        self.params = params
        self.ratings = {}

    def start_season(self, teams):
        new = self.params.promoted if self.ratings else 1500
        self.ratings = {t: self.ratings.get(t, new) for t in teams}

    def predict(self, home, away):
        """Hồi quy logistic có thứ tự: hơn điểm nhiều thì nghiêng về thắng, sát nhau thì dễ hòa."""
        p = self.params
        x = p.slope * (self.ratings[home] + p.home_advantage - self.ratings[away]) / 400
        win = 1 / (1 + exp(p.draw_width - x))
        lose = 1 / (1 + exp(p.draw_width + x))
        return Prediction((win, 1 - win - lose, lose))

    def update(self, results):
        p = self.params
        for home, away, home_goals, away_goals in results:
            actual = 1 if home_goals > away_goals else 0.5 if home_goals == away_goals else 0
            change = p.k * (actual - expected_score(self.ratings[home] + p.home_advantage, self.ratings[away]))
            self.ratings[home] += change
            self.ratings[away] -= change
