import unittest

from model.baselines import AlwaysHome, EloModel, EloParams, expected_score


class EloTest(unittest.TestCase):
    def test_vi_du_tinh_tay(self):
        # A 1600 điểm đá sân nhà với B 1500 điểm, lợi thế sân nhà 60 điểm: kỳ vọng của A khoảng 0,72
        self.assertAlmostEqual(expected_score(1600 + 60, 1500), 0.72, places=2)
        for goals, change in (((1, 0), 5.7), ((1, 1), -4.3), ((0, 1), -14.3)):
            m = EloModel(EloParams(k=20, home_advantage=60))
            m.start_season(["A", "B"])
            m.ratings = {"A": 1600, "B": 1500}
            m.update([("A", "B", *goals)])
            self.assertAlmostEqual(m.ratings["A"], 1600 + change, places=1)
            self.assertAlmostEqual(m.ratings["B"], 1500 - change, places=1)

    def test_doi_manh_hon_co_xac_suat_thang_cao_hon(self):
        m = EloModel()
        m.start_season(["A", "B"])
        even = m.predict("A", "B").probs
        m.ratings["A"] += 200
        strong = m.predict("A", "B").probs
        self.assertAlmostEqual(sum(strong), 1)
        self.assertGreater(strong[0], even[0])
        self.assertLess(strong[2], even[2])
        self.assertGreater(even[0], even[2])  # hai đội ngang nhau thì chủ nhà vẫn nhỉnh hơn

    def test_khong_co_loi_the_san_nha_thi_hai_doi_ngang_nhau_co_xac_suat_bang_nhau(self):
        m = EloModel(EloParams(home_advantage=0))
        m.start_season(["A", "B"])
        win, draw, lose = m.predict("A", "B").probs
        self.assertAlmostEqual(win, lose)

    def test_doi_moi_len_hang_bat_dau_thap_hon(self):
        m = EloModel()
        m.start_season(["A", "B"])
        m.start_season(["A", "C"])
        self.assertLess(m.ratings["C"], m.ratings["A"])
        self.assertNotIn("B", m.ratings)


class AlwaysHomeTest(unittest.TestCase):
    def test_luon_nghieng_ve_doi_nha(self):
        p = AlwaysHome().predict("A", "B").probs
        self.assertEqual(max(p), p[0])
        self.assertAlmostEqual(sum(p), 1)


if __name__ == "__main__":
    unittest.main()
