import unittest
from datetime import date

from model.data import Match

try:
    from model.experiments import predict_by_season
except ModuleNotFoundError as error:
    if error.name not in ("numpy", "sklearn", "catboost"):
        raise
    predict_by_season = None


class RemembersLastSeason:
    """Mô hình giả: đoán theo tỉ lệ kết quả trong dữ liệu nó được học."""

    def fit(self, x, y):
        self.rates = [sum(y == result) / len(y) for result in range(3)]
        return self

    def predict_proba(self, x):
        return [self.rates for _ in x]


@unittest.skipUnless(predict_by_season, "chưa cài thư viện trong model/requirements.txt")
class PredictBySeasonTest(unittest.TestCase):
    def test_moi_mua_chi_hoc_tu_cac_mua_truoc(self):
        results = {2020: (1, 0), 2021: (0, 0), 2022: (0, 1)}  # mùa 2020 toàn chủ nhà thắng, 2021 toàn hòa, 2022 toàn thua
        rows = [(Match("en", s, date(s, 8, 1), "A", "B", *goals), {"x": [0]}) for s, goals in results.items()]
        probs = predict_by_season(rows, ["x"], RemembersLastSeason, [2021, 2022])
        self.assertEqual(probs, [(1, 0, 0), (0.5, 0.5, 0)])


if __name__ == "__main__":
    unittest.main()
