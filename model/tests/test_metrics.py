import unittest

from model.metrics import brier, by_confidence, calibration, difference, outcome, rps, summarise, top_pick

# Dự đoán: đội nhà thắng 56%, hòa 23%, đội khách thắng 21%
PROBS = (0.56, 0.23, 0.21)


class MetricsTest(unittest.TestCase):
    def test_ket_qua_theo_ti_so(self):
        self.assertEqual([outcome(2, 0), outcome(1, 1), outcome(0, 3)], [0, 1, 2])

    def test_rps_phat_nang_dan_theo_do_lech(self):
        self.assertAlmostEqual(rps(PROBS, 0), 0.12, places=2)
        self.assertAlmostEqual(rps(PROBS, 1), 0.18, places=2)
        self.assertAlmostEqual(rps(PROBS, 2), 0.47, places=2)

    def test_du_doan_hoan_hao_thi_sai_so_bang_0(self):
        self.assertEqual(rps((0, 0, 1), 2), 0)
        self.assertEqual(brier((0, 0, 1), 2), 0)

    def test_brier_cong_binh_phuong_ca_ba_ket_qua(self):
        self.assertAlmostEqual(brier(PROBS, 0), 0.44**2 + 0.23**2 + 0.21**2)

    def test_chon_ket_qua_co_xac_suat_cao_nhat(self):
        self.assertEqual([top_pick(PROBS), top_pick((0.2, 0.5, 0.3)), top_pick((0.3, 0.3, 0.4))], [0, 1, 2])

    def test_tong_hop_nhieu_tran(self):
        s = summarise([(PROBS, 0), (PROBS, 2)])
        self.assertEqual((s["matches"], s["accuracy"]), (2, 0.5))
        self.assertAlmostEqual(s["rps"], (rps(PROBS, 0) + rps(PROBS, 2)) / 2)

    def test_hieu_chuan_so_xac_suat_bao_voi_ti_le_that(self):
        # Bốn trận đều báo đội nhà 70%, thật ra thắng 3 trong 4
        rows = calibration([((0.7, 0.2, 0.1), r) for r in (0, 0, 0, 2)])
        seventy = next(r for r in rows if r["from"] == 0.7)
        self.assertEqual((seventy["count"], seventy["happened"]), (4, 0.75))
        self.assertAlmostEqual(seventy["predicted"], 0.7)

    def test_ti_le_dung_theo_muc_do_chac_chan(self):
        sure, unsure = (0.75, 0.15, 0.10), (0.38, 0.30, 0.32)
        rows = by_confidence([(sure, 0), (sure, 0), (sure, 1), (unsure, 2)], levels=(0, 0.5, 0.7))
        self.assertEqual([(r["from"], r["to"], r["count"]) for r in rows], [(0, 0.5, 1), (0.7, 1, 3)])  # mức trống thì bỏ
        self.assertAlmostEqual(rows[1]["accuracy"], 2 / 3)

    def test_chenh_lech_kem_khoang_tin_cay(self):
        mean, margin = difference([1, 2, 3, 4], [0, 1, 2, 3])
        self.assertEqual((mean, margin), (1, 0))
        mean, margin = difference([1, 0, 1, 0], [0, 1, 0, 1])
        self.assertEqual(mean, 0)
        self.assertAlmostEqual(margin, 1.96 / 2)  # chênh lệch +1, -1, +1, -1: chưa đủ để nói bên nào hơn


if __name__ == "__main__":
    unittest.main()
