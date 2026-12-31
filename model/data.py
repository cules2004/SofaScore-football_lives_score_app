"""Dữ liệu trận đấu: đọc bảng tỉ số các mùa cũ đã làm sạch trong data/matches.csv."""
import csv
from datetime import date
from pathlib import Path
from typing import NamedTuple, Optional

MATCHES_CSV = Path(__file__).parent / "data" / "matches.csv"
RESULTS = Path(__file__).parent / "results"

LEAGUES = {"en": "Premier League", "es": "La Liga", "de": "Bundesliga", "it": "Serie A", "fr": "Ligue 1"}

# Chia dữ liệu theo mùa, không trộn ngẫu nhiên. Số ghi là năm bắt đầu mùa giải.
# Các mùa trước 2016 chỉ để mô hình khởi động, không chấm điểm.
TUNING = range(2016, 2023)  # 2016/17 đến 2022/23: chọn các con số của mô hình
SELECTION = range(2023, 2025)  # 2023/24 và 2024/25: so sánh và chọn mô hình
TEST = range(2025, 2027)  # 2025/26 và đầu mùa 2026/27: bài thi, chỉ chấm sau khi đã chốt mô hình


class Match(NamedTuple):
    league: str  # en, es, de, it, fr
    season: int  # năm bắt đầu mùa giải: 2025 là mùa 2025/26
    date: date
    home: str
    away: str
    home_goals: Optional[int]  # None nếu chưa đá
    away_goals: Optional[int]


def load_matches(path=MATCHES_CSV):
    with open(path, encoding="utf-8", newline="") as f:
        return [
            Match(r["league"], int(r["season"]), date.fromisoformat(r["date"]), r["home"], r["away"],
                  int(r["home_goals"]), int(r["away_goals"]))
            for r in csv.DictReader(f)
        ]
