"""Mô hình chính: Poisson cập nhật dần sau mỗi ngày thi đấu.

Mỗi đội có hai chỉ số, 1 là mức trung bình của giải:
  - tấn công 1,2: ghi nhiều hơn trung bình 20%
  - phòng ngự 0,8: thủng lưới ít hơn trung bình 20% (càng thấp càng tốt)

Trước trận:  bàn dự kiến của đội nhà = trung bình bàn của chủ nhà × tấn công đội nhà × phòng ngự đội khách
Sau trận:    ghi nhiều hơn dự kiến thì tấn công tăng, và phòng ngự đối thủ xấu đi, cùng một tỉ lệ

Các bài báo làm cơ sở cho từng bước nằm ở phần "Nguồn tham khảo" trong README.md.
"""
from dataclasses import dataclass
from math import exp, factorial, prod


@dataclass(frozen=True)
class Params:
    """Các con số được chọn trên mùa 2016/17 đến 2022/23 (xem tune.py)."""

    learning_rate: float = 0.017  # mỗi bàn ngoài dự kiến làm chỉ số đổi khoảng 1,7%
    home_learning_rate: float = 0.001  # lợi thế sân nhà của giải cũng đổi dần, nhưng chậm
    promoted_gap: float = 0.2  # đội mới lên hạng ghi ít hơn trung bình 20%, thủng lưới nhiều hơn 20%
    draw_correction: float = -0.07  # Poisson thuần đoán hơi thiếu tỉ số 0-0 và 1-1


PARAMS = Params()
MAX_GOALS = 10  # khả năng một đội ghi hơn 10 bàn là không đáng kể


@dataclass
class Prediction:
    home_goals: float  # số bàn dự kiến
    away_goals: float
    probs: tuple  # (đội nhà thắng, hòa, đội khách thắng)
    scores: dict  # {(bàn đội nhà, bàn đội khách): xác suất}
    why: tuple = ()  # với mỗi đội: (trung bình của giải, sức tấn công, phòng ngự đối thủ)


def poisson(mean):
    """Xác suất ghi đúng 0, 1, 2, ... bàn khi trung bình ghi `mean` bàn."""
    return [exp(-mean) * mean**k / factorial(k) for k in range(MAX_GOALS + 1)]


def predict_scores(home_goals, away_goals, draw_correction):
    """Từ số bàn dự kiến của hai đội ra xác suất của từng tỉ số, rồi cộng lại thành thắng, hòa, thua."""
    home, away = poisson(home_goals), poisson(away_goals)
    scores = {(h, a): home[h] * away[a] for h in range(MAX_GOALS + 1) for a in range(MAX_GOALS + 1)}

    # Hiệu chỉnh Dixon-Coles cho bốn tỉ số thấp. Hệ số âm: tăng 0-0 và 1-1, giảm 1-0 và 0-1.
    scores[0, 0] *= 1 - home_goals * away_goals * draw_correction
    scores[1, 0] *= 1 + away_goals * draw_correction
    scores[0, 1] *= 1 + home_goals * draw_correction
    scores[1, 1] *= 1 - draw_correction

    total = sum(scores.values())
    scores = {score: p / total for score, p in scores.items()}
    win = sum(p for (h, a), p in scores.items() if h > a)
    draw = sum(p for (h, a), p in scores.items() if h == a)
    return Prediction(home_goals, away_goals, (win, draw, 1 - win - draw), scores)


class PoissonModel:
    """Chỉ số của các đội trong MỘT giải."""

    def __init__(self, params=PARAMS):
        self.params = params
        self.home_average = 1.5  # số bàn trung bình của chủ nhà, chỉ là điểm xuất phát
        self.away_average = 1.2
        self.attack = {}
        self.defence = {}

    def start_season(self, teams):
        """Đội ở lại giữ nguyên chỉ số. Đội không có ở mùa trước là đội mới lên hạng."""
        gap = self.params.promoted_gap if self.attack else 0  # mùa đầu tiên thì đội nào cũng là 1
        self.attack = {t: self.attack.get(t, 1 - gap) for t in teams}
        self.defence = {t: self.defence.get(t, 1 + gap) for t in teams}
        self._normalise()

    def factors(self, home, away):
        """Ba số nhân với nhau ra số bàn dự kiến, của đội nhà và của đội khách."""
        return (
            (self.home_average, self.attack[home], self.defence[away]),
            (self.away_average, self.attack[away], self.defence[home]),
        )

    def expected_goals(self, home, away):
        return [prod(f) for f in self.factors(home, away)]

    def predict(self, home, away):
        prediction = predict_scores(*self.expected_goals(home, away), self.params.draw_correction)
        prediction.why = self.factors(home, away)
        return prediction

    def update(self, results):
        """results: các trận trong cùng một ngày, dạng (đội nhà, đội khách, bàn đội nhà, bàn đội khách)."""
        surprises = []  # tính hết trước khi sửa chỉ số, để thứ tự các trận trong ngày không quan trọng
        for home, away, home_goals, away_goals in results:
            expected_home, expected_away = self.expected_goals(home, away)
            surprises.append((home, away, home_goals - expected_home, away_goals - expected_away))

        for home, away, extra_home, extra_away in surprises:
            home_factor = exp(self.params.learning_rate * extra_home)
            away_factor = exp(self.params.learning_rate * extra_away)
            self.attack[home] *= home_factor
            self.defence[away] *= home_factor
            self.attack[away] *= away_factor
            self.defence[home] *= away_factor

            advantage = exp(self.params.home_learning_rate * (extra_home - extra_away))
            self.home_average *= advantage
            self.away_average /= advantage
        self._normalise()

    def _normalise(self):
        """Đưa trung bình cả giải về 1 để chỉ số luôn dễ đọc. Phần chia ra được nhân vào số bàn trung bình
        của giải, nên dự đoán không thay đổi."""
        for ratings in (self.attack, self.defence):
            mean = sum(ratings.values()) / len(ratings)
            for team in ratings:
                ratings[team] /= mean
            self.home_average *= mean
            self.away_average *= mean
