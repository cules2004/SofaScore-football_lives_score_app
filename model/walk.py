"""Đi qua lịch sử đúng như ngoài đời: dự đoán trước, biết kết quả sau.

Đây là chỗ duy nhất đưa kết quả trận đấu cho Poisson và Elo, nên cũng là chỗ duy nhất có thể gây lỗi "nhìn trước
kết quả". tests/test_walk.py kiểm tra việc này bằng cách đổi kết quả tương lai rồi xem dự đoán quá khứ có đổi không.
"""
from itertools import groupby


def walk_days(matches, make_model):
    """Đi qua từng ngày thi đấu của MỘT giải. Trả về (các trận trong ngày, dự đoán trước trận, mô hình sau ngày đó)."""
    model, season = make_model(), None
    for _, group in groupby(sorted(matches, key=lambda m: m.date), key=lambda m: m.date):
        today = list(group)
        if today[0].season != season:
            season = today[0].season
            # Danh sách đội lấy từ lịch thi đấu của mùa, thứ đã công bố trước khi mùa giải bắt đầu
            model.start_season(sorted({t for m in matches if m.season == season for t in (m.home, m.away)}))

        # 1. Dự đoán TẤT CẢ trận của ngày hôm nay
        predictions = [model.predict(m.home, m.away) for m in today]
        # 2. Rồi mới cho mô hình biết tỉ số của ngày hôm nay
        results = [(m.home, m.away, m.home_goals, m.away_goals) for m in today if m.home_goals is not None]
        if results:
            model.update(results)
        yield today, predictions, model


def walk_forward(matches, make_model):
    """Trả về danh sách (trận, dự đoán trước trận) theo thứ tự ngày. Mỗi giải dùng một mô hình riêng."""
    rows = []
    for league in sorted({m.league for m in matches}):
        for today, predictions, _ in walk_days([m for m in matches if m.league == league], make_model):
            rows += zip(today, predictions)
    return sorted(rows, key=lambda row: row[0].date)
