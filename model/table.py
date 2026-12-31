"""Luật xếp hạng của 5 giải: bằng điểm thì so gì trước, bao nhiêu đội xuống hạng.

Tra ngày 31/12/2026. Nguồn của từng giải nằm ở phần "Mô phỏng mùa giải" trong README.md.
"""
from itertools import groupby

# Bằng điểm thì so lần lượt. "h2h" là chỉ tính các trận giữa những đội đang bằng nhau (đối đầu trực tiếp).
# Hết các tiêu chí này thì bốc thăm. Luật thật còn vài bước nữa (thẻ phạt, đá thêm một trận), nhưng gần như không bao giờ dùng tới.
TIE_BREAKERS = {
    "en": ("goal_difference", "goals", "h2h_points", "h2h_away_goals"),
    "es": ("h2h_points", "h2h_goal_difference", "goal_difference", "goals"),
    "de": ("goal_difference", "goals", "h2h_goal_difference", "h2h_away_goals"),
    "it": ("h2h_points", "h2h_goal_difference", "goal_difference", "goals"),
    "fr": ("goal_difference", "h2h_points", "h2h_goal_difference", "goals"),
}


def relegation_places(teams):
    """(số đội xuống hạng thẳng, số đội phải đá play-off trụ hạng). Giải 18 đội là Bundesliga và Ligue 1 bây giờ."""
    return (2, 1) if teams == 18 else (3, 0)


def head_to_head(group, scores):
    """Bảng nhỏ chỉ gồm các trận giữa những đội trong `group`. scores: {(đội nhà, đội khách): (bàn, bàn)}."""
    table = {t: {"h2h_points": 0, "h2h_goal_difference": 0, "h2h_away_goals": 0} for t in group}
    for home in group:
        for away in group:
            if (home, away) in scores:
                h, a = scores[home, away]
                table[home]["h2h_points"] += 3 if h > a else h == a
                table[away]["h2h_points"] += 3 if a > h else h == a
                table[home]["h2h_goal_difference"] += h - a
                table[away]["h2h_goal_difference"] += a - h
                table[away]["h2h_away_goals"] += a
    return table


def rank(teams, points, goal_difference, goals, scores, league, rng):
    """Xếp hạng cuối mùa, đội đầu bảng đứng trước. points, goal_difference, goals: {đội: số}."""
    rules = TIE_BREAKERS[league]
    first_h2h = next(i for i, rule in enumerate(rules) if rule.startswith("h2h"))
    whole_season = {"goal_difference": goal_difference, "goals": goals}
    before = [points] + [whole_season[rule] for rule in rules[:first_h2h]]

    def level(team):
        return [column[team] for column in before]

    ranking = []
    for _, group in groupby(sorted(teams, key=level, reverse=True), key=level):
        group = list(group)
        if len(group) > 1:
            h2h = head_to_head(group, scores)
            group.sort(reverse=True, key=lambda t: (
                [h2h[t][rule] if rule in h2h[t] else whole_season[rule][t] for rule in rules[first_h2h:]], rng.random()))
        ranking += group
    return ranking
