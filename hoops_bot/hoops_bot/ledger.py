"""A JSON file recording every bet the bot has placed."""

import json
import os
from datetime import datetime, timedelta


class Ledger:
    def __init__(self, path):
        self.path = path
        self.data = {"start_bankroll": None, "bets": []}
        if os.path.exists(path):
            with open(path) as f:
                self.data = json.load(f)

    def save(self):
        tmp = self.path + ".tmp"
        with open(tmp, "w") as f:
            json.dump(self.data, f, indent=2)
        os.replace(tmp, self.path)

    @property
    def start_bankroll(self):
        return self.data.get("start_bankroll")

    def set_start_bankroll(self, amount):
        if self.data.get("start_bankroll") is None:
            self.data["start_bankroll"] = amount

    def record(self, pick, filled, live, now):
        self.data["bets"].append({
            "time": now.isoformat(),
            "live": live,
            "ticker": pick.ticker,
            "event_ticker": pick.event_ticker,
            "team": pick.team,
            "opponent": pick.opponent,
            "game_start": pick.start.isoformat(),
            "price": pick.price,
            "fair_prob": round(pick.fair_prob, 4),
            "edge": round(pick.edge, 4),
            "contracts": filled,
            "cost": round(filled * pick.stake / pick.count, 2) if pick.count else 0,
            "notes": pick.reasons,
            "crowd_share": None if pick.crowd_share is None else round(pick.crowd_share, 3),
            "crowd_backers": pick.crowd_backers,
        })

    def record_parlay(self, parlay, placed, live, now):
        """`placed` False means it was only suggested (live parlays aren't automated yet)."""
        self.data.setdefault("parlays", []).append({
            "time": now.isoformat(),
            "live": live,
            "placed": placed,
            "legs": [{"team": p.team, "opponent": p.opponent, "event_ticker": p.event_ticker,
                      "ticker": p.ticker, "fair_prob": round(p.fair_prob, 4)} for p in parlay.legs],
            "fair_prob": round(parlay.fair_prob, 4),
            "max_price": parlay.max_price,
            "contracts": parlay.count if placed else 0,
            "cost": parlay.stake if placed else 0,
        })

    def _week_start(self, now):
        return (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)

    def parlays_this_week(self, now):
        monday = self._week_start(now)
        return sum(1 for p in self.data.get("parlays", []) if datetime.fromisoformat(p["time"]) >= monday)

    def parlay_events(self):
        return {leg["event_ticker"] for p in self.data.get("parlays", []) for leg in p["legs"]}

    def staked(self):
        return sum(b["cost"] for b in self.data["bets"]) + sum(p["cost"] for p in self.data.get("parlays", []))

    def _bets(self):
        return [b for b in self.data["bets"] if b["contracts"] > 0]

    def bets_this_week(self, now):
        monday = self._week_start(now)
        return sum(1 for b in self._bets() if datetime.fromisoformat(b["time"]) >= monday)

    def event_tickers(self):
        return {b["event_ticker"] for b in self._bets()}
