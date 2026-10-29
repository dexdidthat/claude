"""Kalshi trading API client (https://docs.kalshi.com).

Kalshi is a CFTC-regulated exchange with an official API for automated
trading, including NBA game-winner contracts. Each contract pays $1 if the
named team wins and $0 if not; its price in dollars is the market's
probability.
"""

import base64
import time
import uuid
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import urlparse

from .http import request_json
from .teams import team_from_text, team_from_ticker_suffix

PROD_URL = "https://api.elections.kalshi.com/trade-api/v2"
DEMO_URL = "https://demo-api.kalshi.co/trade-api/v2"
NBA_GAME_SERIES = "KXNBAGAME"


@dataclass
class Contract:
    ticker: str
    event_ticker: str
    team: str
    yes_ask: float  # dollars to buy one "this team wins" contract
    close_time: datetime | None


def _dollars(market, name):
    """Read a price whether the API sends `yes_ask_dollars` or cents in `yes_ask`."""
    if market.get(f"{name}_dollars") not in (None, ""):
        return float(market[f"{name}_dollars"])
    if market.get(name) is not None:
        return market[name] / 100.0
    return None


def parse_contracts(markets):
    contracts = []
    for m in markets:
        if m.get("status") not in (None, "open", "active"):
            continue
        ask = _dollars(m, "yes_ask")
        if ask is None or not 0 < ask < 1:
            continue
        team = team_from_ticker_suffix(m["ticker"].rsplit("-", 1)[-1])
        if team is None:
            team = team_from_text(m.get("yes_sub_title") or m.get("subtitle") or "")
        if team is None:
            continue
        close = m.get("close_time") or m.get("expected_expiration_time")
        close = datetime.fromisoformat(close.replace("Z", "+00:00")) if close else None
        contracts.append(Contract(m["ticker"], m["event_ticker"], team, ask, close))
    return contracts


class KalshiClient:
    def __init__(self, key_id=None, private_key_pem=None, base_url=DEMO_URL):
        """Without a key the client can still read markets, just not trade."""
        self.key_id = key_id
        self.base_url = base_url.rstrip("/")
        self._path_prefix = urlparse(self.base_url).path
        self._key = None
        if key_id and private_key_pem:
            from cryptography.hazmat.primitives import serialization

            self._key = serialization.load_pem_private_key(private_key_pem, password=None)

    @property
    def can_trade(self):
        return self._key is not None

    def _sign(self, method, path):
        if self._key is None:
            return {}
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import padding

        ts = str(int(time.time() * 1000))
        message = f"{ts}{method}{self._path_prefix}{path}".encode()
        sig = self._key.sign(
            message,
            padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=padding.PSS.DIGEST_LENGTH),
            hashes.SHA256(),
        )
        return {
            "KALSHI-ACCESS-KEY": self.key_id,
            "KALSHI-ACCESS-TIMESTAMP": ts,
            "KALSHI-ACCESS-SIGNATURE": base64.b64encode(sig).decode(),
        }

    def _call(self, method, path, params=None, body=None):
        return request_json(method, self.base_url + path, params=params, body=body,
                            headers=self._sign(method, path))

    def nba_contracts(self):
        markets, cursor = [], None
        while True:
            params = {"series_ticker": NBA_GAME_SERIES, "status": "open", "limit": 200}
            if cursor:
                params["cursor"] = cursor
            page = self._call("GET", "/markets", params=params)
            markets += page.get("markets", [])
            cursor = page.get("cursor")
            if not cursor:
                return parse_contracts(markets)

    def balance(self):
        """Cash available to trade, in dollars."""
        data = self._call("GET", "/portfolio/balance")
        if data.get("balance_dollars") not in (None, ""):
            return float(data["balance_dollars"])
        return data["balance"] / 100.0

    def buy_yes(self, ticker, count, max_price):
        """Buy up to `count` YES contracts at no more than `max_price` dollars.

        Immediate-or-cancel, so nothing is left resting on the book if the
        price has moved. Returns how many contracts were bought.
        """
        order = self._call("POST", "/portfolio/orders", body={
            "ticker": ticker,
            "client_order_id": str(uuid.uuid4()),
            "action": "buy",
            "side": "yes",
            "type": "limit",
            "count": int(count),
            "yes_price_dollars": f"{max_price:.4f}",
            "time_in_force": "immediate_or_cancel",
        }).get("order", {})
        for key in ("fill_count_fp", "fill_count", "taker_fill_count"):
            if order.get(key) not in (None, ""):
                return int(float(order[key]))
        return 0
