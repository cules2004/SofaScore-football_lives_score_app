import io
import unittest
from contextlib import redirect_stdout
from datetime import date

from model.data import Match

try:
    from model.experiments import average, predict_by_season, report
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
class ExperimentsTest(unittest.TestCase):
    def test_moi_mua_chi_hoc_tu_cac_mua_truoc(self):
        results = {2020: (1, 0), 2021: (0, 0), 2022: (0, 1)}  # mùa 2020 toàn chủ nhà thắng, 2021 toàn hòa, 2022 toàn thua
        rows = [(Match("en", s, date(s, 8, 1), "A", "B", *goals), {"x": [0]}) for s, goals in results.items()]
        probs = predict_by_season(rows, ["x"], RemembersLastSeason, [2021, 2022])
        self.assertEqual(probs, [(1, 0, 0), (0.5, 0.5, 0)])

    def test_so_sanh_hai_mo_hinh_theo_tung_giai_doan(self):
        matches = [Match("en", s, date(s, 8, 1), "A", "B", 1, 0) for s in (2020, 2021)]  # đội nhà thắng cả hai
        good, bad = [(1, 0, 0), (0.6, 0.2, 0.2)], [(0.4, 0.3, 0.3)] * 2
        with redirect_stdout(io.StringIO()):
            row = report("Tốt", matches, good, {"2020": [2020], "all": [2020, 2021]}, bad)
        self.assertEqual((row["2020"]["matches"], row["all"]["matches"]), (1, 2))
        self.assertEqual(row["2020"]["rps"], 0)
        self.assertLess(row["all"]["change"], 0)  # sai số thấp hơn, tức là tốt hơn

    def test_ban_ket_hop_la_trung_binh_cong(self):
        [(win, draw, lose)] = average([(0.6, 0.2, 0.2)], [(0.4, 0.4, 0.2)])
        self.assertAlmostEqual(win, 0.5)
        self.assertAlmostEqual(draw, 0.3)
        self.assertAlmostEqual(lose, 0.2)


if __name__ == "__main__":
    unittest.main()
