"""Các thước đo chất lượng dự đoán.

Mỗi dự đoán là ba xác suất theo thứ tự (đội nhà thắng, hòa, đội khách thắng).
Kết quả thật là vị trí trong bộ ba đó: 0, 1 hoặc 2.
"""
from math import log, sqrt


def outcome(home_goals, away_goals):
    return 0 if home_goals > away_goals else 1 if home_goals == away_goals else 2


def top_pick(probs):
    """Kết quả mô hình nghiêng về nhất."""
    return max(range(3), key=lambda i: probs[i])


def rps(probs, result):
    """Ranked Probability Score, 0 là hoàn hảo. Thước đo chính vì hiểu thứ tự thắng > hòa > thua."""
    first = probs[0] - (result == 0)
    first_two = probs[0] + probs[1] - (result <= 1)
    return (first**2 + first_two**2) / 2


def brier(probs, result):
    return sum((p - (i == result)) ** 2 for i, p in enumerate(probs))


def log_loss(probs, result):
    return -log(max(probs[result], 1e-12))


def summarise(rows):
    """rows: danh sách (xác suất, kết quả thật)."""
    n = len(rows)
    mean = lambda score: sum(score(p, r) for p, r in rows) / n
    return {
        "matches": n,
        "accuracy": mean(lambda p, r: top_pick(p) == r),
        "rps": mean(rps),
        "brier": mean(brier),
        "log_loss": mean(log_loss),
    }


def calibration(rows, bins=10):
    """Khi mô hình báo khoảng 60%, việc đó có xảy ra khoảng 60% không? Gộp cả ba loại kết quả."""
    groups = [[] for _ in range(bins)]
    for probs, result in rows:
        for i, p in enumerate(probs):
            groups[min(int(p * bins), bins - 1)].append((p, i == result))
    return [
        {
            "from": i / bins,
            "to": (i + 1) / bins,
            "predicted": sum(p for p, _ in g) / len(g),
            "happened": sum(h for _, h in g) / len(g),
            "count": len(g),
        }
        for i, g in enumerate(groups)
        if g
    ]


def by_confidence(rows, levels=(0, 0.4, 0.5, 0.6, 0.7, 0.8)):
    """Khi mô hình chắc hơn thì có đúng nhiều hơn không? Chia trận theo xác suất cao nhất trong ba kết quả."""
    table = []
    for low, high in zip(levels, (*levels[1:], 1)):
        group = [(p, r) for p, r in rows if low <= max(p) < high]
        if group:
            table.append({"from": low, "to": high, "count": len(group), "accuracy": summarise(group)["accuracy"]})
    return table


def difference(scores_a, scores_b):
    """Trung bình của (a - b) trên cùng các trận, kèm sai số ở mức tin cậy 95%.

    Nếu sai số lớn hơn độ lớn của chênh lệch thì chưa thể nói hai mô hình khác nhau.
    """
    d = [a - b for a, b in zip(scores_a, scores_b)]
    mean = sum(d) / len(d)
    variance = sum((x - mean) ** 2 for x in d) / len(d)
    return mean, 1.96 * sqrt(variance / len(d))
