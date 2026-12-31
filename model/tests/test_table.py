import random
import unittest
from collections import Counter

from model.table import rank


def table(results, league):
    """results: {(đội nhà, đội khách): (bàn, bàn)}. Trả về thứ hạng dạng chuỗi, vd "ABC"."""
    points, difference, goals = Counter(), Counter(), Counter()
    for (home, away), (h, a) in results.items():
        points[home] += 3 if h > a else h == a
        points[away] += 3 if a > h else h == a
        difference[home] += h - a
        difference[away] += a - h
        goals[home] += h
        goals[away] += a
    teams = sorted({t for pair in results for t in pair})
    return "".join(rank(teams, points, difference, goals, results, league, random.Random(1)))


class RankTest(unittest.TestCase):
    def test_nhieu_diem_hon_thi_dung_tren_du_hieu_so_kem(self):
        results = {("A", "B"): (1, 0), ("A", "C"): (1, 0), ("B", "C"): (9, 0)}
        for league in ("en", "es", "de", "it", "fr"):
            self.assertEqual(table(results, league), "ABC")

    def test_y_va_tay_ban_nha_so_doi_dau_truoc_ba_giai_kia_so_hieu_so_truoc(self):
        # A và B cùng 3 điểm: A thắng B, nhưng B thắng đậm C
        results = {("A", "B"): (1, 0), ("B", "C"): (5, 0), ("C", "D"): (0, 0)}
        for league in ("es", "it"):
            self.assertEqual(table(results, league)[:2], "AB")
        for league in ("en", "de", "fr"):
            self.assertEqual(table(results, league)[:2], "BA")

    def test_bang_ca_hieu_so_thi_anh_so_ban_thang_con_phap_so_doi_dau(self):
        # A và B cùng 3 điểm, hiệu số 0. A thắng B, nhưng B ghi nhiều bàn hơn.
        results = {("A", "B"): (1, 0), ("C", "A"): (1, 0), ("B", "D"): (4, 3)}
        order = {league: table(results, league) for league in ("en", "fr")}
        self.assertLess(order["en"].index("B"), order["en"].index("A"))
        self.assertLess(order["fr"].index("A"), order["fr"].index("B"))

    def test_ba_doi_bang_diem_thi_lap_bang_nho_giua_ba_doi(self):
        # Vòng tròn A thắng B, B thắng C, C thắng A: bằng điểm đối đầu, C hơn hiệu số đối đầu.
        # Trận A thắng đậm D không được tính vào bảng nhỏ.
        results = {("A", "B"): (1, 0), ("B", "C"): (1, 0), ("C", "A"): (3, 0),
                   ("A", "D"): (9, 0), ("B", "D"): (1, 0), ("C", "D"): (1, 0)}
        self.assertEqual(table(results, "es"), "CBAD")
        self.assertEqual(table(results, "en"), "ACBD")

    def test_giong_het_nhau_thi_boc_tham(self):
        results = {("A", "B"): (1, 1), ("B", "A"): (1, 1)}
        points = difference = goals = {"A": 2, "B": 2}
        rng = random.Random(1)
        first = Counter(rank(["A", "B"], points, difference, goals, results, "en", rng)[0] for _ in range(400))
        self.assertTrue(150 < first["A"] < 250)


if __name__ == "__main__":
    unittest.main()
