import unittest
import unicodedata

from model.predict import predict_season
from model.tests.test_walk import fake_league

TEAMS = [f"Đội {i}" for i in range(6)]


def match(id, day, home, away, home_goals=None, away_goals=None, season=2022):
    return {"id": id, "league": "en", "season": season, "date": f"2022-08-{day:02d}", "home": home, "away": away,
            "homeGoals": home_goals, "awayGoals": away_goals}


class PredictSeasonTest(unittest.TestCase):
    def setUp(self):
        self.history = fake_league()  # hai mùa 2020 và 2021 của sáu đội

    def predict(self, matches):
        return {p["id"]: p for p in predict_season(matches, self.history)}

    def test_du_doan_moi_tran_kem_ly_do_va_ti_so(self):
        p = self.predict([match(1, 1, TEAMS[0], TEAMS[1])])[1]
        self.assertAlmostEqual(sum(p["probs"]), 1, places=3)
        home_average, attack, defence = p["why"]["home"]
        self.assertAlmostEqual(home_average * attack * defence, p["expectedGoals"][0], places=2)
        self.assertEqual(len(p["scores"]), 4)
        self.assertEqual(p["scores"], sorted(p["scores"], key=lambda s: -s["p"]))

    def test_ket_qua_mua_nay_lam_doi_du_doan_cac_tran_sau(self):
        later = match(2, 20, TEAMS[0], TEAMS[1])
        before = self.predict([later])[2]
        after = self.predict([match(1, 1, TEAMS[0], TEAMS[2], 7, 0), later])[2]
        self.assertGreater(after["probs"][0], before["probs"][0])

    def test_bo_qua_cac_tran_cung_mua_trong_du_lieu_cu(self):
        # Mùa đang đá lấy trọn từ database, không tính một trận hai lần
        early = [m._replace(season=2022) for m in fake_league(seasons=1)]
        self.history += early
        one = self.predict([match(1, 1, TEAMS[0], TEAMS[1])])
        self.history = fake_league()
        self.assertEqual(one, self.predict([match(1, 1, TEAMS[0], TEAMS[1])]))

    def test_ten_doi_viet_khac_kieu_unicode_van_nhan_ra(self):
        name = unicodedata.normalize("NFD", TEAMS[0])
        self.assertNotEqual(name, TEAMS[0])
        self.assertEqual(self.predict([match(1, 1, name, TEAMS[1])])[1]["probs"],
                         self.predict([match(1, 1, TEAMS[0], TEAMS[1])])[1]["probs"])

    def test_bao_loi_khi_nhieu_ten_doi_khong_khop(self):
        strange = [match(i, 1, f"Lạ {i}", f"Lạ {i + 10}") for i in range(2)]
        with self.assertRaisesRegex(ValueError, "Lạ 0"):
            self.predict(strange)


if __name__ == "__main__":
    unittest.main()
