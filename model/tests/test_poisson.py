import math
import unittest
from dataclasses import replace

from model.poisson import PARAMS, PoissonModel


def model_with(attack, defence, home_average=1.5, away_average=1.25, **params):
    m = PoissonModel(replace(PARAMS, **params))
    m.start_season(attack)
    m.home_average, m.away_average = home_average, away_average
    m.attack, m.defence = dict(attack), dict(defence)
    return m


class PredictTest(unittest.TestCase):
    def test_vi_du_tinh_tay(self):
        # Trung bình chủ nhà 1,5 × tấn công A 1,2 × phòng ngự B 1,0 = 1,8 bàn. Đội khách: 1,25 × 1,0 × 0,8 = 1,0 bàn.
        m = model_with({"A": 1.2, "B": 1.0}, {"A": 0.8, "B": 1.0}, draw_correction=0)
        p = m.predict("A", "B")
        self.assertAlmostEqual(p.home_goals, 1.8)
        self.assertAlmostEqual(p.away_goals, 1.0)
        self.assertEqual(p.why, ((1.5, 1.2, 1.0), (1.25, 1.0, 0.8)))  # ba số nhân với nhau, để giải thích dự đoán
        self.assertEqual([round(x, 2) for x in p.probs], [0.56, 0.23, 0.21])
        self.assertAlmostEqual(p.scores[(1, 1)], 0.109, places=3)
        self.assertAlmostEqual(p.scores[(2, 1)], 0.099, places=3)

    def test_ba_xac_suat_cong_lai_bang_1(self):
        for goals in ((0.3, 0.2), (1.5, 1.2), (4.5, 0.4)):
            m = model_with({"A": 1, "B": 1}, {"A": 1, "B": 1}, *goals)
            self.assertAlmostEqual(sum(m.predict("A", "B").probs), 1)
            self.assertAlmostEqual(sum(m.predict("A", "B").scores.values()), 1)

    def test_chinh_ti_le_hoa_lam_tang_0_0_va_1_1(self):
        teams = ({"A": 1, "B": 1}, {"A": 1, "B": 1})
        plain = model_with(*teams, draw_correction=0).predict("A", "B")
        fixed = model_with(*teams, draw_correction=-0.07).predict("A", "B")
        for score in ((0, 0), (1, 1)):
            self.assertGreater(fixed.scores[score], plain.scores[score])
        for score in ((1, 0), (0, 1)):
            self.assertLess(fixed.scores[score], plain.scores[score])
        self.assertAlmostEqual(fixed.scores[(2, 1)], plain.scores[(2, 1)])
        self.assertGreater(fixed.probs[1], plain.probs[1])


class UpdateTest(unittest.TestCase):
    def test_ghi_nhieu_hon_du_kien_thi_tan_cong_tang_va_doi_thu_thu_kem_di(self):
        teams = {t: 1.0 for t in "ABCD"}
        m = model_with(teams, teams, 1.5, 1.0, learning_rate=0.017, home_learning_rate=0)
        m.update([("A", "B", 3, 1)])  # A được dự kiến 1,5 bàn nhưng ghi 3; B ghi đúng 1 bàn như dự kiến
        up = math.exp(0.017 * 1.5)
        self.assertAlmostEqual(m.attack["A"] / m.attack["C"], up)
        self.assertAlmostEqual(m.defence["B"] / m.defence["C"], up)
        self.assertAlmostEqual(m.attack["B"], m.attack["C"])
        self.assertAlmostEqual(m.defence["A"], m.defence["C"])

    def test_1_luon_la_muc_trung_binh_cua_giai(self):
        teams = {t: 1.0 for t in "ABCD"}
        m = model_with(teams, teams)
        m.update([("A", "B", 6, 0), ("C", "D", 2, 2)])
        self.assertAlmostEqual(sum(m.attack.values()) / 4, 1)
        self.assertAlmostEqual(sum(m.defence.values()) / 4, 1)

    def test_dua_trung_binh_ve_1_khong_doi_du_doan(self):
        m = model_with({"A": 1.4, "B": 0.9}, {"A": 0.7, "B": 1.6})
        before = m.predict("A", "B").probs
        m._normalise()
        for a, b in zip(before, m.predict("A", "B").probs):
            self.assertAlmostEqual(a, b)

    def test_loi_the_san_nha_tu_giam_khi_doi_khach_hay_thang(self):
        teams = {t: 1.0 for t in "ABCD"}
        m = model_with(teams, teams, 1.5, 1.2)
        m.update([("A", "B", 0, 3), ("C", "D", 0, 3)])
        self.assertLess(m.home_average / m.away_average, 1.5 / 1.2)

    def test_thu_tu_cac_tran_trong_ngay_khong_anh_huong(self):
        teams = {t: 1.0 for t in "ABCD"}
        day = [("A", "B", 4, 0), ("C", "D", 1, 2)]
        one, two = model_with(teams, teams), model_with(teams, teams)
        one.update(day)
        two.update(day[::-1])
        for t in "ABCD":
            self.assertAlmostEqual(one.attack[t], two.attack[t], places=12)
        self.assertAlmostEqual(one.home_average, two.home_average, places=12)


class SeasonTest(unittest.TestCase):
    def test_mua_dau_tien_moi_doi_nhu_nhau(self):
        m = PoissonModel()
        m.start_season(["A", "B"])
        self.assertEqual((m.attack, m.defence), ({"A": 1, "B": 1}, {"A": 1, "B": 1}))

    def test_doi_o_lai_giu_chi_so_doi_moi_len_hang_bat_dau_yeu_hon(self):
        m = model_with({"A": 1.3, "B": 1.1, "C": 0.6}, {"A": 0.8, "B": 1.0, "C": 1.2})
        m.start_season(["A", "B", "D"])  # C xuống hạng, D mới lên
        self.assertEqual(set(m.attack), {"A", "B", "D"})
        self.assertAlmostEqual(m.attack["A"] / m.attack["B"], 1.3 / 1.1)
        self.assertAlmostEqual(m.attack["D"] / m.attack["B"], (1 - PARAMS.promoted_gap) / 1.1)
        self.assertAlmostEqual(m.defence["D"] / m.defence["B"], (1 + PARAMS.promoted_gap) / 1.0)
        self.assertLess(m.attack["D"], 1)
        self.assertGreater(m.defence["D"], 1)


if __name__ == "__main__":
    unittest.main()
