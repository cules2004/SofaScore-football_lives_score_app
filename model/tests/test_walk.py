import random
import unittest
from datetime import date, timedelta

from model.baselines import EloModel
from model.data import Match
from model.features import Features
from model.poisson import PoissonModel
from model.walk import walk_forward


def fake_league(seed=1, teams=6, seasons=2):
    """Lịch vòng tròn hai lượt với tỉ số ngẫu nhiên."""
    rng = random.Random(seed)
    names = [f"Đội {i}" for i in range(teams)]
    matches = []
    for season in range(2020, 2020 + seasons):
        pairs = [(h, a) for h in names for a in names if h != a]
        rng.shuffle(pairs)
        for i, (h, a) in enumerate(pairs):
            day = date(season, 8, 1) + timedelta(days=i // 2)  # mỗi ngày hai trận
            matches.append(Match("en", season, day, h, a, rng.randint(0, 4), rng.randint(0, 3)))
    return matches


class NoPeekingTest(unittest.TestCase):
    """Bằng chứng mô hình không nhìn trước kết quả: đổi tương lai thì dự đoán trong quá khứ phải y nguyên."""

    def setUp(self):
        self.matches = fake_league()
        self.cut = self.matches[40].date

    def changed(self, when):
        return [m._replace(home_goals=9, away_goals=0) if when(m.date) else m for m in self.matches]

    def test_doi_ket_qua_tu_ngay_d_tro_di_khong_doi_du_doan_den_het_ngay_d(self):
        for make in (PoissonModel, EloModel, Features):
            before = walk_forward(self.matches, make)
            after = walk_forward(self.changed(lambda d: d >= self.cut), make)
            for (m, p), (_, q) in zip(before, after):
                if m.date <= self.cut:
                    self.assertEqual(p, q, f"{make.__name__} nhìn trước ở {m}")

    def test_doi_ket_qua_truoc_ngay_d_thi_du_doan_sau_do_phai_doi(self):
        # Đối chứng: nếu bài trên luôn đạt vì mô hình không học gì thì bài này sẽ báo lỗi
        for make in (PoissonModel, EloModel, Features):
            before = walk_forward(self.matches, make)
            after = walk_forward(self.changed(lambda d: d < self.cut), make)
            later = [(p, q) for (m, p), (_, q) in zip(before, after) if m.date >= self.cut]
            self.assertTrue(all(p != q for p, q in later))


class WalkTest(unittest.TestCase):
    def test_moi_tran_duoc_du_doan_dung_mot_lan_theo_thu_tu_ngay(self):
        matches = fake_league()
        shuffled = matches[:]
        random.Random(3).shuffle(shuffled)
        out = [m for m, _ in walk_forward(shuffled, PoissonModel)]
        self.assertEqual(sorted(out), sorted(matches))
        self.assertEqual([m.date for m in out], sorted(m.date for m in matches))

    def test_cac_giai_khong_anh_huong_nhau(self):
        en = fake_league(1)
        es = [m._replace(league="es") for m in fake_league(2)]
        alone = {m: p.probs for m, p in walk_forward(en, PoissonModel)}
        together = {m: p.probs for m, p in walk_forward(en + es, PoissonModel) if m.league == "en"}
        self.assertEqual(alone, together)

    def test_tran_chua_da_van_co_du_doan_nhung_khong_lam_doi_chi_so(self):
        matches = fake_league()
        last = matches[-1].date
        future = [m._replace(date=last + timedelta(days=7 + i), home_goals=None, away_goals=None)
                  for i, m in enumerate(matches[-4:])]
        out = walk_forward(matches + future, PoissonModel)
        self.assertEqual(len(out), len(matches) + 4)
        known = walk_forward(matches + future[-1:], PoissonModel)
        self.assertEqual(out[-1][1].probs, known[-1][1].probs)


if __name__ == "__main__":
    unittest.main()
