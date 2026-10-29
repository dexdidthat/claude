"""Fair win probabilities from sportsbook odds (The Odds API).

Sportsbooks build a margin (the "vig") into their prices, so the implied
probabilities of both sides add up to more than 100%. We remove it and
average the books, leaning on the sharpest ones, to get a fair estimate
that the Kalshi price is then compared against.
"""

from dataclasses import dataclass
from datetime import datetime
from statistics import median

from .http import request_json

ODDS_URL = "https://api.the-odds-api.com/v4/sports/basketball_nba/odds"
SCORES_URL = "https://api.the-odds-api.com/v4/sports/basketball_nba/scores"

# Books whose lines move fastest on information; trusted over the rest.
SHARP_BOOKS = {"pinnacle", "circasports", "betonlineag", "lowvig", "betfair_ex_eu", "betfair_ex_uk"}


@dataclass
class Game:
    home: str
    away: str
    start: datetime
    fair: dict  # team name -> fair win probability
    books: int  # number of books the estimate came from


def devig(decimal_odds):
    """[1.80, 2.10] -> fair probabilities that add up to 1."""
    implied = [1.0 / o for o in decimal_odds]
    total = sum(implied)
    return [p / total for p in implied]


def fair_probabilities(event, sharp_weight=3.0):
    """Fair win probability per team for one Odds API event, or None."""
    home, away = event["home_team"], event["away_team"]
    per_book = []  # (weight, p_home)
    for book in event.get("bookmakers", []):
        for market in book.get("markets", []):
            if market.get("key") != "h2h":
                continue
            prices = {o["name"]: o["price"] for o in market.get("outcomes", [])}
            if home not in prices or away not in prices or len(prices) != 2:
                continue
            if min(prices[home], prices[away]) <= 1.0:
                continue
            p_home, _ = devig([prices[home], prices[away]])
            weight = sharp_weight if book.get("key") in SHARP_BOOKS else 1.0
            per_book.append((weight, p_home))
    if not per_book:
        return None
    # Throw out books far from the median (stale or wrong lines).
    mid = median(p for _, p in per_book)
    kept = [(w, p) for w, p in per_book if abs(p - mid) <= 0.06] or per_book
    p_home = sum(w * p for w, p in kept) / sum(w for w, _ in kept)
    return {home: p_home, away: 1.0 - p_home}, len(kept)


def parse_games(events):
    games = []
    for ev in events:
        result = fair_probabilities(ev)
        if result is None:
            continue
        fair, n = result
        start = datetime.fromisoformat(ev["commence_time"].replace("Z", "+00:00"))
        games.append(Game(ev["home_team"], ev["away_team"], start, fair, n))
    return games


def fetch_games(api_key, regions="us,us2,eu"):
    events = request_json("GET", ODDS_URL, params={
        "apiKey": api_key,
        "regions": regions,
        "markets": "h2h",
        "oddsFormat": "decimal",
    })
    return parse_games(events)


def fetch_scores(api_key, days_from=3):
    """Finished games from the last few days, for grading crowd picks."""
    return request_json("GET", SCORES_URL, params={"apiKey": api_key, "daysFrom": days_from})
