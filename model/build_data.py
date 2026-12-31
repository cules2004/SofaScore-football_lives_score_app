"""Tải tỉ số các mùa cũ từ openfootball rồi làm sạch, ghi vào data/matches.csv.

Nguồn: https://github.com/openfootball/football.json (tác giả cho dùng tự do, không giới hạn)
Chạy:  python -m model.build_data
Chỉ cần chạy lại khi muốn lấy thêm trận mới, vì matches.csv đã có sẵn trong repo.
"""
import csv
import json
import sys
from datetime import date
from urllib.error import HTTPError
from urllib.request import urlopen

from model.data import LEAGUES, MATCHES_CSV, Match

URL = "https://raw.githubusercontent.com/openfootball/football.json/master/{season}/{league}.1.json"
FIRST_SEASON = 2010
LAST_SEASON = 2026

# Kết quả không được quyết định trên sân (xử thua, hủy, hoãn) thì không nói lên sức mạnh của hai đội
NOT_DECIDED_ON_THE_PITCH = {"awarded", "cancelled", "canceled", "postponed"}

# Mười trận vòng cuối Serie A 2024/25 thiếu tỉ số trong tệp JSON.
# Tỉ số lấy từ tệp gốc của cùng tác giả: https://github.com/openfootball/italy/blob/master/2024-25/1-seriea.txt
MISSING_SCORES = {
    ("2025-05-23", "Como 1907"): (0, 2),
    ("2025-05-23", "SSC Napoli"): (2, 0),
    ("2025-05-24", "Bologna FC 1909"): (1, 3),
    ("2025-05-24", "AC Milan"): (2, 0),
    ("2025-05-25", "Atalanta BC"): (2, 3),
    ("2025-05-25", "Empoli FC"): (1, 2),
    ("2025-05-25", "SS Lazio"): (0, 1),
    ("2025-05-25", "Torino FC"): (0, 2),
    ("2025-05-25", "Udinese Calcio"): (2, 3),
    ("2025-05-25", "Venezia FC"): (2, 3),
}

# Các mùa cũ viết tên đội khác bây giờ. Đổi hết về tên hiện tại, nếu không mô hình sẽ tưởng là hai đội.
CURRENT_NAMES = {
    # Anh
    "Aston Villa": "Aston Villa FC",
    "Birmingham City": "Birmingham City FC",
    "Blackburn Rovers": "Blackburn Rovers FC",
    "Bolton Wanderers": "Bolton Wanderers FC",
    "Brighton & Hove Albion": "Brighton & Hove Albion FC",
    "Cardiff City": "Cardiff City FC",
    "Crystal Palace": "Crystal Palace FC",
    "Huddersfield Town": "Huddersfield Town AFC",
    "Hull City": "Hull City AFC",
    "Leicester City": "Leicester City FC",
    "Manchester City": "Manchester City FC",
    "Manchester United": "Manchester United FC",
    "Newcastle United": "Newcastle United FC",
    "Norwich City": "Norwich City FC",
    "Queens Park Rangers": "Queens Park Rangers FC",
    "Sheffield United": "Sheffield United FC",
    "Stoke City": "Stoke City FC",
    "Swansea City": "Swansea City AFC",
    "Tottenham Hotspur": "Tottenham Hotspur FC",
    "West Bromwich Albion": "West Bromwich Albion FC",
    "West Ham United": "West Ham United FC",
    "Wigan Athletic": "Wigan Athletic FC",
    "Wolverhampton Wanderers": "Wolverhampton Wanderers FC",
    # Tây Ban Nha
    "Atlético Madrid": "Club Atlético de Madrid",
    "CD Alavés": "Deportivo Alavés",
    "Deportivo La Coruña": "RC Deportivo La Coruña",
    "Espanyol Barcelona": "RCD Espanyol de Barcelona",
    "RC Celta": "RC Celta de Vigo",
    "Rayo Vallecano": "Rayo Vallecano de Madrid",
    "Real Betis": "Real Betis Balompié",
    "Real Madrid": "Real Madrid CF",
    "Real Sociedad": "Real Sociedad de Fútbol",
    "Real Valladolid": "Real Valladolid CF",
    # Đức
    "1899 Hoffenheim": "TSG 1899 Hoffenheim",
    "Bayer Leverkusen": "Bayer 04 Leverkusen",
    "Bayern München": "FC Bayern München",
    "Bor. Mönchengladbach": "Borussia Mönchengladbach",
    "FC St. Pauli": "FC St. Pauli 1910",
    "SpVgg Greuther Fürth": "SpVgg Greuther Fürth 1903",
    "Werder Bremen": "SV Werder Bremen",
    # Ý
    "Atalanta": "Atalanta BC",
    "Bologna FC": "Bologna FC 1909",
    "Hellas Verona": "Hellas Verona FC",
    "Inter": "FC Internazionale Milano",
    "Juventus": "Juventus FC",
    "Lazio Roma": "SS Lazio",
    "Parma FC": "Parma Calcio 1913",
    "Sampdoria": "UC Sampdoria",
    "Sassuolo Calcio": "US Sassuolo Calcio",
    # Pháp
    "AS Monaco": "AS Monaco FC",
    "ESTAC Troyes": "ES Troyes AC",
    "Olympique Marseille": "Olympique de Marseille",
    "Paris Saint-Germain": "Paris Saint-Germain FC",
    "RC Lens": "Racing Club de Lens",
    "RC Strasbourg": "RC Strasbourg Alsace",
    "Stade Rennais": "Stade Rennais FC 1901",
}


def parse(raw, league, season):
    """raw: nội dung một tệp JSON của openfootball. Trả về các trận đã đá, bỏ những trận không dùng được."""
    matches = []
    for m in raw["matches"]:
        home = CURRENT_NAMES.get(m["team1"], m["team1"])
        away = CURRENT_NAMES.get(m["team2"], m["team2"])
        score = m.get("score")
        if isinstance(score, dict):
            score = score.get("ft")
        score = score or MISSING_SCORES.get((m["date"], home))
        if score and m.get("status") not in NOT_DECIDED_ON_THE_PITCH:
            matches.append(Match(league, season, date.fromisoformat(m["date"]), home, away, *score))
    return matches


def download(league, season):
    url = URL.format(season=f"{season}-{(season + 1) % 100:02d}", league=league)
    try:
        with urlopen(url, timeout=30) as response:
            return json.load(response)
    except HTTPError as error:
        if error.code == 404:  # nguồn chưa có giải này ở mùa đó
            return {"matches": []}
        raise


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    matches = []
    for season in range(FIRST_SEASON, LAST_SEASON + 1):
        found = [m for league in LEAGUES for m in parse(download(league, season), league, season)]
        print(f"Mùa {season}/{(season + 1) % 100:02d}: {len(found)} trận")
        matches += found
    matches.sort(key=lambda m: (m.date, m.league, m.home))

    MATCHES_CSV.parent.mkdir(exist_ok=True)
    with open(MATCHES_CSV, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(Match._fields)
        writer.writerows(matches)
    print(f"Đã ghi {len(matches)} trận vào {MATCHES_CSV}")


if __name__ == "__main__":
    main()
