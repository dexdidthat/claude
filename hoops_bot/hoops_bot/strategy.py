"""Pick which contracts to buy and how much to spend.

The idea: a Kalshi contract priced below the team's fair win probability
(from the sharp sportsbook consensus) is a bet with positive expected
value. Among those we keep the likelier winners whose payout is still
worth it, rank them by expected bankroll growth, and size each one with a
fraction of the Kelly stake so a losing streak can't wipe the account.
"""

import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta


@dataclass
class Settings:
    min_prob: float = 0.45          # only back teams we think win at least this often
    max_price: float = 0.80         # never pay more than this (keeps payout >= 25%)
    min_edge: float = 0.03          # fair prob must beat price + fee by this much
    min_books: int = 3              # books needed to trust the fair probability
    kelly_fraction: float = 0.25    # bet a quarter of the Kelly stake
    max_stake_pct: float = 0.05     # never more than 5% of the bankroll on one game
    max_stake: float = 50.0         # ...or more than this many dollars
    min_stake: float = 1.0
    max_bets_per_week: int = 3
    min_bets_per_week: int = 1
    fallback_weekday: int = 5       # Saturday: if no bet yet this week, relax the edge
    fallback_min_edge: float = 0.0  # ...but never below break-even
    hours_ahead: float = 30.0       # only games starting within this window
    stop_loss_pct: float = 0.40     # stop betting if bankroll falls 40% below its start
    crowd_mode: str = "auto"        # follow | fade | auto | off (see crowd.py)
    crowd_rank_weight: float = 0.5  # how far crowd support can move a bet up or down the list
    crowd_stake_weight: float = 0.25  # ...and scale its stake (still capped by max_stake_pct)
    parlays_per_week: int = 0
    parlay_min_prob: float = 0.30   # 2-leg parlay must hit at least this often (pays ~3x)
    parlay_min_edge: float = 0.03   # fair prob must beat the parlay price + fee by this much
    parlay_stake_share: float = 0.5  # parlay stake as a share of a typical single stake

    @classmethod
    def from_dict(cls, d):
        """`risk = "moderate"` picks a profile; any other key overrides it."""
        values = dict(PROFILES[d.get("risk", "conservative")])
        values.update({k: v for k, v in d.items() if k in cls.__dataclass_fields__})
        return cls(**values)


# Each step bets more often and bigger. None of them changes the edge per bet;
# they trade a steadier bankroll for a bigger average week.
PROFILES = {
    "conservative": {},
    "moderate": {
        "parlays_per_week": 1,
        "min_edge": 0.025, "kelly_fraction": 0.40, "max_stake_pct": 0.08,
        "max_bets_per_week": 5, "min_prob": 0.40, "max_price": 0.82, "hours_ahead": 36.0,
    },
    "aggressive": {
        "parlays_per_week": 2,
        "min_edge": 0.02, "kelly_fraction": 0.60, "max_stake_pct": 0.12, "max_stake": 150.0,
        "max_bets_per_week": 8, "min_prob": 0.38, "max_price": 0.85, "hours_ahead": 48.0,
    },
}


@dataclass
class Pick:
    ticker: str
    event_ticker: str
    team: str
    opponent: str
    start: datetime
    fair_prob: float
    price: float
    edge: float
    stake: float
    count: int
    growth: float
    reasons: list = field(default_factory=list)
    crowd_share: float | None = None  # share of the crowd's support for this team in its game
    crowd_backers: int = 0

    @property
    def payout_if_win(self):
        return self.count * 1.0


def taker_fee(price, count=1):
    """Kalshi taker fee in dollars: 7% of P*(1-P) per contract, rounded up to the cent."""
    return math.ceil(round(0.07 * count * price * (1 - price) * 100, 6)) / 100


def edge(fair_prob, price):
    """Expected profit per contract, in dollars, after the fee."""
    return fair_prob - price - taker_fee(price)


def kelly(fair_prob, cost):
    """Kelly fraction for a contract costing `cost` that pays $1 with prob `fair_prob`."""
    if cost >= 1:
        return 0.0
    return max(0.0, (fair_prob - cost) / (1 - cost))


def log_growth(fair_prob, cost, frac):
    """Expected log bankroll growth from staking `frac` of the bankroll."""
    if frac <= 0:
        return 0.0
    if frac >= 1:
        return -math.inf
    win = frac * (1 - cost) / cost
    return fair_prob * math.log1p(win) + (1 - fair_prob) * math.log1p(-frac)


def _match(contracts, games, now, hours_ahead):
    """Pair each Kalshi contract with its sportsbook game. Yields (contract, game)."""
    for c in contracts:
        for g in games:
            if c.team not in g.fair:
                continue
            if not now <= g.start <= now + timedelta(hours=hours_ahead):
                continue
            # Same matchup can repeat within a few days; the market closes after tip-off.
            if c.close_time and not (g.start - timedelta(hours=6) <= c.close_time <= g.start + timedelta(days=2)):
                continue
            yield c, g
            break


@dataclass
class Parlay:
    legs: list
    fair_prob: float
    max_price: float  # most we'd pay per $1 combo contract
    count: int
    stake: float

    @property
    def payout_if_win(self):
        return self.count * 1.0

    def describe(self):
        return " + ".join(f"{p.team} (vs {p.opponent})" for p in self.legs)


def crowd_signal(share, backers, direction):
    """-1..1: how strongly the crowd backs (or, fading, opposes) a team."""
    if share is None or direction == 0:
        return 0.0
    confidence = min(1.0, backers / 10)
    return direction * (share - 0.5) * 2 * confidence


def candidates(contracts, games, bankroll, s, now, min_edge=None, crowd=None, crowd_dir=0):
    """Every contract worth buying, best first.

    `crowd` maps team -> (support share, backers). It reorders the list and
    nudges stakes but never lets a bet through that fails the price check.
    """
    min_edge = s.min_edge if min_edge is None else min_edge
    picks = []
    for c, g in _match(contracts, games, now, s.hours_ahead):
        q = g.fair[c.team]
        if g.books < s.min_books or q < s.min_prob or c.yes_ask > s.max_price:
            continue
        e = edge(q, c.yes_ask)
        if e < min_edge:
            continue
        cost = c.yes_ask + taker_fee(c.yes_ask)
        share, backers = (crowd or {}).get(c.team, (None, 0))
        sig = crowd_signal(share, backers, crowd_dir)
        frac = s.kelly_fraction * kelly(q, cost) * (1 + s.crowd_stake_weight * sig)
        frac = min(frac, s.max_stake_pct)
        stake = min(frac * bankroll, s.max_stake)
        stake = max(stake, s.min_stake)
        count = int(stake // cost)
        if count < 1 or count * cost > bankroll:
            continue
        opponent = next(t for t in g.fair if t != c.team)
        picks.append(Pick(
            ticker=c.ticker, event_ticker=c.event_ticker, team=c.team, opponent=opponent,
            start=g.start, fair_prob=q, price=c.yes_ask, edge=e,
            stake=round(count * cost, 2), count=count,
            growth=log_growth(q, cost, count * cost / bankroll) * (1 + s.crowd_rank_weight * sig),
            crowd_share=share, crowd_backers=backers,
        ))
    picks.sort(key=lambda p: p.growth, reverse=True)
    return picks


def parlay_max_price(fair_prob, min_edge):
    """Highest whole-cent price at which a parlay still clears `min_edge` after the fee."""
    for cents in range(int(fair_prob * 100), 0, -1):
        if edge(fair_prob, cents / 100) >= min_edge:
            return cents / 100
    return None


def build_parlay(picks, s):
    """Two qualifying legs from different games: the likeliest pair that hits often enough.

    Each leg already beats its own price, so the pair is worth playing if the
    combo is quoted no higher than `max_price`. Legs are treated as
    independent, which holds for different games.
    """
    best = None
    by_game = {}
    for p in sorted(picks, key=lambda p: -p.fair_prob):
        by_game.setdefault(p.event_ticker, p)
    legs = list(by_game.values())
    for i in range(len(legs)):
        for j in range(i + 1, len(legs)):
            prob = legs[i].fair_prob * legs[j].fair_prob
            if prob >= s.parlay_min_prob and (best is None or prob > best[0]):
                best = (prob, [legs[i], legs[j]])
    if best is None:
        return None
    prob, pair = best
    price = parlay_max_price(prob, s.parlay_min_edge)
    if price is None:
        return None
    single = sum(p.stake for p in pair) / 2
    count = max(1, int(single * s.parlay_stake_share // (price + taker_fee(price))))
    return Parlay(pair, prob, price, count, round(count * (price + taker_fee(price)), 2))


def choose(contracts, games, bankroll, start_bankroll, ledger, s, now, crowd=None, crowd_dir=0):
    """The picks to place right now, respecting weekly limits and the stop loss."""
    if bankroll < start_bankroll * (1 - s.stop_loss_pct):
        return [], "stop loss hit: bankroll is down {:.0%}".format(1 - bankroll / start_bankroll)
    placed = ledger.bets_this_week(now)
    room = s.max_bets_per_week - placed
    if room <= 0:
        return [], f"already placed {placed} bets this week"

    done_events = ledger.event_tickers()
    picks = [p for p in candidates(contracts, games, bankroll, s, now, crowd=crowd, crowd_dir=crowd_dir)
             if p.event_ticker not in done_events]
    note = f"{len(picks)} contract(s) clear the {s.min_edge:.0%} edge bar"

    if not picks and placed < s.min_bets_per_week and now.weekday() >= s.fallback_weekday:
        relaxed = [p for p in candidates(contracts, games, bankroll, s, now, s.fallback_min_edge, crowd, crowd_dir)
                   if p.event_ticker not in done_events]
        if relaxed:
            best = relaxed[0]
            best.count = max(1, int(s.min_stake // (best.price + taker_fee(best.price))))
            best.stake = round(best.count * (best.price + taker_fee(best.price)), 2)
            best.reasons.append("weekly minimum: smallest stake on the best break-even-or-better bet")
            return [best], "no strong edge this week, placing the weekly minimum bet"

    # One bet per game, best first.
    chosen, seen = [], set()
    for p in picks:
        if p.event_ticker in seen:
            continue
        seen.add(p.event_ticker)
        chosen.append(p)
        if len(chosen) >= room:
            break
    return chosen, note


def choose_parlay(contracts, games, bankroll, start_bankroll, ledger, s, now, crowd=None, crowd_dir=0):
    """At most `parlays_per_week` small parlays a week, built only from qualifying legs."""
    if bankroll < start_bankroll * (1 - s.stop_loss_pct):
        return None
    if ledger.parlays_this_week(now) >= s.parlays_per_week:
        return None
    done = ledger.parlay_events()
    picks = [p for p in candidates(contracts, games, bankroll, s, now, crowd=crowd, crowd_dir=crowd_dir)
             if p.event_ticker not in done]
    return build_parlay(picks, s)
