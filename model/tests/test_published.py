import unittest
from datetime import date

from model.data import Match
from model.published import frozen_half, second_half
from model.tests.test_walk import fake_league


class PublishedTest(unittest.TestCase):
    def test_nua_sau_la_cac_tran_sau_khi_mot_nua_so_tran_da_da(self):
        matches = [Match("en", 2021, date(2021, 8, day), "A", "B", 1, 0) for day in (1, 2, 2, 3, 4, 5)]
        self.assertEqual([m.date.day for m in second_half(matches)], [3, 4, 5])

    def test_nua_sau_khong_lam_doi_du_doan(self):
        # Đổi hết tỉ số nửa sau mùa: xác suất phải y nguyên, vì mô hình đã ngừng cập nhật từ giữa mùa
        history = fake_league()
        late = set(second_half([m for m in history if m.season == 2021]))
        changed = [m._replace(home_goals=9, away_goals=0) if m in late else m for m in history]
        before = [probs for _, probs in frozen_half(history, 2021)]
        self.assertEqual(before, [probs for _, probs in frozen_half(changed, 2021)])
        self.assertEqual(len(before), len(late))


if __name__ == "__main__":
    unittest.main()
