import unittest

from model.data import SELECTION, TEST, TUNING
from model.poisson import Params
from model.tune import tune, tuning_matches


class TuneTest(unittest.TestCase):
    def test_tim_ra_gia_tri_cho_sai_so_thap_nhat(self):
        # Sai số giả, thấp nhất khi learning_rate = 0,02 và promoted_gap = 0,1
        def score(p):
            return (p.learning_rate - 0.02) ** 2 + (p.promoted_gap - 0.1) ** 2

        candidates = {"learning_rate": [0.01, 0.02, 0.03], "promoted_gap": [0, 0.1, 0.2]}
        best = tune(score, Params(learning_rate=0.01, promoted_gap=0), candidates)
        self.assertEqual((best.learning_rate, best.promoted_gap), (0.02, 0.1))

    def test_lap_lai_khi_cac_con_so_anh_huong_nhau(self):
        # Giá trị tốt nhất của số này phụ thuộc số kia, nên chỉnh một vòng là chưa đủ
        def score(p):
            return (p.learning_rate - p.promoted_gap) ** 2 + 3 * (p.promoted_gap - 3) ** 2

        values = [0, 1, 2, 3]
        best = tune(score, Params(learning_rate=0, promoted_gap=0), {"learning_rate": values, "promoted_gap": values})
        self.assertEqual((best.learning_rate, best.promoted_gap), (3, 3))


class SplitTest(unittest.TestCase):
    def test_cac_phan_khong_giao_nhau_va_theo_thu_tu_thoi_gian(self):
        self.assertLess(max(TUNING), min(SELECTION))
        self.assertLess(max(SELECTION), min(TEST))

    def test_chinh_thong_so_khong_dung_toi_cac_mua_sau(self):
        self.assertEqual(max(m.season for m in tuning_matches()), max(TUNING))


if __name__ == "__main__":
    unittest.main()
