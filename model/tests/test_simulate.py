import random
import unittest

from model.backtest_season import draw_score
from model.poisson import PoissonModel, predict_scores
from model.simulate import draw_seasons, play_out, simulate, simulate_league
from model.tests.test_walk import fake_league


class PlayOutTest(unittest.TestCase):
    def setUp(self):
        self.teams = [f"Đội {i}" for i in range(20)]
        self.model = PoissonModel()
        self.model.start_season(self.teams)
        self.fixtures = [(h, a) for h in self.teams for a in self.teams if h != a]

    def test_tong_xac_suat_bang_dung_so_suat(self):
        for size, relegation, playoff in ((20, 3, 0), (18, 2, 1)):
            teams = self.teams[:size]
            self.model.attack = self.model.defence = dict.fromkeys(teams, 1)
            fixtures = [(h, a) for h, a in self.fixtures if h in teams and a in teams]
            out = play_out(self.model, {}, fixtures, "de", 100, 1).values()
            for event, places in (("title", 1), ("top4", 4), ("playoff", playoff), ("relegation", relegation)):
                self.assertAlmostEqual(sum(t[event] for t in out), places)

    def test_doi_manh_hon_vo_dich_nhieu_hon(self):
        self.model.attack[self.teams[3]] = 1.6
        out = play_out(self.model, {}, self.fixtures, "en", 200, 1)
        self.assertEqual(max(out, key=lambda t: out[t]["title"]), self.teams[3])

    def test_het_tran_thi_ket_qua_chac_chan(self):
        played = {(h, a): (1, 0) if int(h[4:]) < int(a[4:]) else (0, 1) for h, a in self.fixtures}
        out = play_out(self.model, played, [], "en", 20, 1)
        self.assertEqual([t for t in self.teams if out[t]["title"] == 1], self.teams[:1])
        self.assertEqual([t for t in self.teams if out[t]["relegation"] == 1], self.teams[-3:])

        # Đội đầu bảng bị trừ nhiều điểm thì mất chức vô địch
        out = play_out(self.model, played, [], "en", 20, 1, adjustments={self.teams[0]: -10})
        self.assertEqual(out[self.teams[1]]["title"], 1)

    def test_serie_a_bang_diem_o_ngoi_dau_thi_da_them_mot_tran(self):
        played = {(h, a): (1, 0) if int(h[4:]) < int(a[4:]) else (0, 1) for h, a in self.fixtures}
        level = {self.teams[0]: -6}  # bằng điểm đội thứ hai, nhưng hơn ở đối đầu
        self.assertEqual(play_out(self.model, played, [], "es", 400, 1, level)[self.teams[0]]["title"], 1)
        self.assertAlmostEqual(play_out(self.model, played, [], "it", 400, 1, level)[self.teams[0]]["title"], 0.5, delta=0.1)

    def test_quay_so_dung_xac_suat_cua_mo_hinh(self):
        home, away = self.teams[:2]
        probs = self.model.predict(home, away).probs
        drawn = [scores[0] for scores in draw_seasons(self.model, [(home, away)], 20_000, random.Random(1))]
        self.assertAlmostEqual(sum(h > a for h, a in drawn) / 20_000, probs[0], delta=0.015)
        self.assertAlmostEqual(sum(h == a for h, a in drawn) / 20_000, probs[1], delta=0.015)

    def test_cach_quay_so_dung_de_so_sanh_cung_dung_xac_suat(self):
        rng = random.Random(1)
        drawn = [draw_score(1.6, 1.1, -0.07, rng) for _ in range(20_000)]
        expected = predict_scores(1.6, 1.1, -0.07).scores
        for score in ((0, 0), (1, 1), (1, 0), (2, 1)):
            self.assertAlmostEqual(drawn.count(score) / 20_000, expected[score], delta=0.01)


class SimulateLeagueTest(unittest.TestCase):
    def setUp(self):
        self.matches = fake_league()  # sáu đội, mỗi đội 10 trận một mùa

    def test_tinh_lai_vong_cu_khong_nhin_truoc_ket_qua(self):
        season = [m for m in self.matches if m.season == 2021]
        cut = season[14].date  # sau vòng 5 là 15 trận
        changed = [m._replace(home_goals=9, away_goals=0) if m.season == 2021 and m.date > cut else m for m in self.matches]
        now_empty = [m._replace(home_goals=None, away_goals=None) if m.season == 2021 and m.date > cut else m for m in self.matches]
        before = simulate_league(self.matches, "en", [5], 200)
        self.assertEqual(before, simulate_league(changed, "en", [5], 200))
        # Tính lại sau vòng 5 dùng đúng những gì biết được lúc đó
        self.assertEqual(before[0]["teams"].keys(), simulate_league(now_empty, "en", [5], 200)[0]["teams"].keys())
        self.assertEqual(before, simulate_league(now_empty, "en", [5], 200))

    def test_tra_ve_dung_cac_vong_duoc_hoi_va_vong_chua_da_thi_bo_qua(self):
        half = [m._replace(home_goals=None, away_goals=None) if m.season == 2021 and i % 30 >= 16 else m
                for i, m in enumerate(self.matches)]
        self.assertEqual([r["round"] for r in simulate_league(half, "en", [None, 2, 5, 9], 10)], [2, 5, None])

    def test_goi_tu_node_ke_ca_tran_xu_thua_va_diem_bi_tru(self):
        def row(m, i):
            return {"id": i, "league": "en", "season": 2021, "date": m.date.isoformat(), "home": m.home, "away": m.away,
                    "homeGoals": None, "awayGoals": None, "awarded": [3, 0] if m.home == "Đội 0" else [0, 0]}

        history = [m for m in self.matches if m.season == 2020]
        rows = [row(m, i) for i, m in enumerate(m for m in self.matches if m.season == 2021)]
        request = {"matches": rows, "jobs": [{"league": "en", "round": None}], "runs": 20}
        # Mọi trận đều đã xử, nên bảng điểm quyết định hết
        self.assertEqual(simulate(request, history)[0]["teams"]["Đội 0"]["title"], 1)
        punished = simulate({**request, "adjustments": {"en": {"Đội 0": -30}}}, history)
        self.assertEqual(punished[0]["teams"]["Đội 0"]["title"], 0)


if __name__ == "__main__":
    unittest.main()
