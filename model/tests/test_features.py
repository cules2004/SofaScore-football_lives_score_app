import unittest
from datetime import date

from model.data import Match
from model.features import Features, build_features, rest_and_congestion


class FeaturesTest(unittest.TestCase):
    def setUp(self):
        self.f = Features()
        self.f.start_season(["A", "B", "C"])
        self.f.update([("A", "B", 2, 0)])
        self.f.update([("C", "A", 1, 1)])

    def test_moi_yeu_to_deu_la_doi_nha_tru_doi_khach(self):
        x = self.f.predict("A", "B")
        self.assertEqual(x["Điểm 5 trận gần nhất"], [2])  # A thắng và hòa: trung bình 2 điểm. B thua: 0 điểm
        self.assertEqual(x["Hiệu số 5 trận gần nhất"], [3])  # A trung bình +1, B trung bình -2
        self.assertEqual(x["Điểm trên bảng xếp hạng"], [4])
        self.assertGreater(x["Điểm Elo"][0], 0)
        self.assertEqual([-v for v in self.f.predict("B", "A")["Điểm Elo"]], x["Điểm Elo"])

    def test_phong_do_san_nha_san_khach_chi_tinh_dung_san(self):
        # A đã thắng một trận sân nhà (3 điểm). B mới đá sân khách một trận và thua (0 điểm)
        self.assertEqual(self.f.predict("A", "B")["Phong độ sân nhà, sân khách"], [3])

    def test_chuoi_thang_thua(self):
        self.f.update([("A", "C", 1, 0)])
        self.f.update([("A", "C", 1, 0)])
        # A thắng 2 trận liền (trước đó hòa). B thua 1 trận
        self.assertEqual(self.f.predict("A", "B")["Chuỗi thắng, thua"], [3])

    def test_doi_dau(self):
        self.assertGreater(self.f.predict("A", "B")["Đối đầu 5 lần gần nhất"][0], 0)
        self.assertLess(self.f.predict("B", "A")["Đối đầu 5 lần gần nhất"][0], 0)
        self.assertEqual(self.f.predict("B", "C")["Đối đầu 5 lần gần nhất"], [0])

    def test_sang_mua_moi_thi_diem_bat_dau_lai_va_nho_diem_mua_truoc(self):
        self.f.start_season(["A", "B", "D"])
        x = self.f.predict("A", "B")
        self.assertEqual(x["Điểm trên bảng xếp hạng"], [0])
        self.assertEqual(x["Điểm mùa trước"], [4])

    def test_ngay_nghi_va_so_tran_21_ngay(self):
        days = [date(2025, 8, 1), date(2025, 8, 4), date(2025, 8, 30)]
        first, second, third = [Match("en", 2025, d, h, a, 1, 0) for d, h, a in zip(days, "ABA", "BCB")]
        x = rest_and_congestion([third, first, second])
        self.assertEqual(x[first], ([14, 14], [0, 0]))  # trận đầu tiên: coi như nghỉ đủ
        self.assertEqual(x[second], ([3, 14], [1, 0]))  # B vừa đá 3 ngày trước, C chưa đá trận nào
        self.assertEqual(x[third], ([14, 14], [0, 0]))  # nghỉ nhiều hơn 14 ngày cũng chỉ tính 14

    def test_gop_moi_yeu_to_cua_mot_tran(self):
        matches = [Match("en", 2025, date(2025, 8, 1 + i), h, a, 1, 0) for i, (h, a) in enumerate(["AB", "BC", "CA"])]
        rows = build_features(matches)
        self.assertEqual([m for m, _ in rows], matches)
        self.assertEqual(rows[1][1]["Số ngày nghỉ"], [1, 14])


if __name__ == "__main__":
    unittest.main()
