import unittest
from collections import Counter, defaultdict
from datetime import date

from model.build_data import parse
from model.data import LEAGUES, load_matches


class ParseTest(unittest.TestCase):
    """Đọc tệp gốc của openfootball."""

    def parse_one(self, league="en", season=2025, **fields):
        match = {"date": "2025-08-16", "team1": "Arsenal FC", "team2": "Chelsea FC", **fields}
        return parse({"matches": [match]}, league, season)

    def test_doc_ti_so_ca_tran(self):
        [match] = self.parse_one(score={"ft": [2, 1], "ht": [0, 1]})
        self.assertEqual(match, ("en", 2025, date(2025, 8, 16), "Arsenal FC", "Chelsea FC", 2, 1))

    def test_doc_tran_0_0_bi_ghi_thanh_danh_sach(self):
        # Từ mùa 2025/26, tệp gốc ghi trận 0-0 là [0, 0] thay vì {"ft": [0, 0]}
        [match] = self.parse_one(score=[0, 0])
        self.assertEqual((match.home_goals, match.away_goals), (0, 0))

    def test_bo_tran_chua_da(self):
        self.assertEqual(self.parse_one(), [])

    def test_bo_ket_qua_khong_quyet_dinh_tren_san(self):
        for status in ("awarded", "cancelled", "canceled", "postponed"):
            self.assertEqual(self.parse_one(status=status, score={"ft": [3, 0]}), [], status)

    def test_doi_ten_cu_thanh_ten_hien_tai(self):
        [match] = self.parse_one(team1="Manchester United", score={"ft": [1, 0]})
        self.assertEqual(match.home, "Manchester United FC")

    def test_dien_ti_so_nguon_bi_thieu(self):
        [match] = self.parse_one("it", 2024, date="2025-05-23", team1="SSC Napoli", team2="Cagliari Calcio")
        self.assertEqual((match.home_goals, match.away_goals), (2, 0))


class MatchesCsvTest(unittest.TestCase):
    """Bảng dữ liệu đã làm sạch phải khớp với những gì biết chắc về các mùa giải."""

    @classmethod
    def setUpClass(cls):
        cls.matches = load_matches()

    def test_cac_mua_da_xong_du_so_tran(self):
        # 20 đội đá 380 trận, 18 đội đá 306 trận. Thiếu chỉ vì các lý do đã biết:
        missing = {
            ("it", 2016): 1, ("fr", 2016): 1, ("it", 2020): 1, ("de", 2024): 1, ("fr", 2024): 1,  # xử thắng thua ngoài sân
            ("fr", 2019): 101,  # Ligue 1 dừng sớm vì Covid
            ("fr", 2025): 1,  # Nantes gặp Toulouse bị hủy
        }
        teams = defaultdict(set)
        for m in self.matches:
            teams[m.league, m.season] |= {m.home, m.away}
        counts = Counter((m.league, m.season) for m in self.matches if m.season < 2026)
        for key, count in counts.items():
            n = len(teams[key])
            self.assertIn(n, (18, 20), key)
            self.assertEqual(count, n * (n - 1) - missing.get(key, 0), key)

    def test_khong_cap_nao_gap_hai_lan_tren_cung_san_trong_mot_mua(self):
        fixtures = Counter((m.league, m.season, m.home, m.away) for m in self.matches)
        self.assertEqual([f for f, n in fixtures.items() if n > 1], [])

    def test_moi_mua_khong_qua_ba_doi_moi(self):
        # Nhiều hơn 3 nghĩa là một đội bị viết hai kiểu tên, và mô hình sẽ tưởng đó là đội mới
        teams = defaultdict(set)
        for m in self.matches:
            teams[m.league, m.season] |= {m.home, m.away}
        for (league, season), names in teams.items():
            if (league, season - 1) in teams:
                self.assertLessEqual(len(names - teams[league, season - 1]), 3, (league, season))

    def test_diem_so_khop_bang_xep_hang_that(self):
        def points(league, season, team):
            total = 0
            for m in self.matches:
                if (m.league, m.season) == (league, season) and team in (m.home, m.away):
                    diff = (m.home_goals - m.away_goals) * (1 if team == m.home else -1)
                    total += 3 if diff > 0 else 1 if diff == 0 else 0
            return total

        self.assertEqual(points("en", 2017, "Manchester City FC"), 100)
        self.assertEqual(points("en", 2019, "Liverpool FC"), 99)
        self.assertEqual(points("de", 2023, "Bayer 04 Leverkusen"), 90)
        self.assertEqual(points("it", 2024, "SSC Napoli"), 82)
        self.assertEqual(points("es", 2012, "FC Barcelona"), 100)
        self.assertEqual(points("fr", 2015, "Paris Saint-Germain FC"), 96)

    def test_du_nam_giai(self):
        self.assertEqual({m.league for m in self.matches}, set(LEAGUES))
