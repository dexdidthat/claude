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
        })

    def _bets(self):
        return [b for b in self.data["bets"] if b["contracts"] > 0]

    def bets_this_week(self, now):
        monday = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
        return sum(1 for b in self._bets() if datetime.fromisoformat(b["time"]) >= monday)

    def event_tickers(self):
        return {b["event_ticker"] for b in self._bets()}
