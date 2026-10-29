import os
import tempfile
import unittest
from datetime import timedelta

from hoops_bot import kalshi, odds, strategy
from hoops_bot.bot import run_once
from hoops_bot.ledger import Ledger
from tests.fixtures import NOW, kalshi_market, odds_event

# Boston fair ~64%, Knicks ~36%.
BOS_NYK = odds_event("Boston Celtics", "New York Knicks", 1.50, 2.70)
# Lakers fair ~55%.
LAL_GSW = odds_event("Los Angeles Lakers", "Golden State Warriors", 1.75, 2.15)


def contracts(*markets):
    return kalshi.parse_contracts(list(markets))


class MathTest(unittest.TestCase):
    def test_fee_matches_kalshi_schedule(self):
        self.assertEqual(strategy.taker_fee(0.50), 0.02)       # 1.75c rounds up
        self.assertEqual(strategy.taker_fee(0.50, 100), 1.75)
        self.assertEqual(strategy.taker_fee(0.99), 0.01)

    def test_edge_is_after_fees(self):
        self.assertAlmostEqual(strategy.edge(0.60, 0.50), 0.08)

    def test_kelly(self):
        self.assertAlmostEqual(strategy.kelly(0.60, 0.50), 0.20)
        self.assertEqual(strategy.kelly(0.40, 0.50), 0.0)


class ChooseTest(unittest.TestCase):
    def setUp(self):
        self.s = strategy.Settings()
        self.games = odds.parse_games([BOS_NYK, LAL_GSW])
        self.ledger = Ledger(os.path.join(tempfile.mkdtemp(), "l.json"))

    def choose(self, cs, bankroll=200, now=NOW):
        return strategy.choose(cs, self.games, bankroll, 200, self.ledger, self.s, now)

    def test_buys_underpriced_favourite(self):
        cs = contracts(kalshi_market("BOSNYK", "BOS", 55), kalshi_market("BOSNYK", "NYK", 47))
        picks, _ = self.choose(cs)
        self.assertEqual([p.team for p in picks], ["Boston Celtics"])
        p = picks[0]
        self.assertGreater(p.edge, 0.06)
        self.assertLessEqual(p.stake, 200 * self.s.max_stake_pct)
        self.assertGreaterEqual(p.count, 1)

    def test_fairly_priced_market_is_left_alone_midweek(self):
        cs = contracts(kalshi_market("BOSNYK", "BOS", 64), kalshi_market("BOSNYK", "NYK", 37))
        picks, _ = self.choose(cs, now=NOW - timedelta(days=4))  # Tuesday
        self.assertEqual(picks, [])

    def test_longshot_is_skipped_even_with_edge(self):
        # Knicks fair ~36% but priced at 25c: big edge, but below min_prob.
        cs = contracts(kalshi_market("BOSNYK", "NYK", 25))
        self.assertEqual(self.choose(cs)[0], [])

    def test_heavy_favourite_with_tiny_payout_is_skipped(self):
        games = odds.parse_games([odds_event("Boston Celtics", "New York Knicks", 1.08, 9.0)])
        cs = contracts(kalshi_market("BOSNYK", "BOS", 85))
        picks, _ = strategy.choose(cs, games, 200, 200, self.ledger, self.s, NOW)
        self.assertEqual(picks, [])

    def test_ranks_bigger_edge_first_and_one_bet_per_game(self):
        cs = contracts(
            kalshi_market("BOSNYK", "BOS", 52), kalshi_market("BOSNYK", "NYK", 30),
            kalshi_market("LALGSW", "LAL", 50),
        )
        picks, _ = self.choose(cs)
        self.assertEqual([p.team for p in picks], ["Boston Celtics", "Los Angeles Lakers"])

    def test_weekly_cap(self):
        self.s.max_bets_per_week = 1
        cs = contracts(kalshi_market("BOSNYK", "BOS", 52), kalshi_market("LALGSW", "LAL", 50))
        self.assertEqual(len(self.choose(cs)[0]), 1)

    def test_stop_loss(self):
        cs = contracts(kalshi_market("BOSNYK", "BOS", 52))
        picks, note = self.choose(cs, bankroll=100)
        self.assertEqual(picks, [])
        self.assertIn("stop loss", note)

    def test_weekly_minimum_takes_a_small_breakeven_bet_on_saturday(self):
        # Boston priced at fair value minus the fee: no 3c edge, but not losing.
        cs = contracts(kalshi_market("BOSNYK", "BOS", 61))
        picks, note = self.choose(cs)
        self.assertEqual(len(picks), 1)
        self.assertLessEqual(picks[0].stake, self.s.min_stake)
        self.assertIn("weekly minimum", note)

    def test_weekly_minimum_never_takes_a_losing_bet(self):
        cs = contracts(kalshi_market("BOSNYK", "BOS", 66))
        self.assertEqual(self.choose(cs)[0], [])

    def test_games_too_far_away_are_ignored(self):
        cs = contracts(kalshi_market("BOSNYK", "BOS", 52))
        picks, _ = self.choose(cs, now=NOW - timedelta(days=2))
        self.assertEqual(picks, [])


class FakeKalshi:
    can_trade = True

    def __init__(self, markets, balance=200.0):
        self.markets, self._balance, self.orders = markets, balance, []

    def balance(self):
        return self._balance

    def nba_contracts(self):
        return kalshi.parse_contracts(self.markets)

    def buy_yes(self, ticker, count, max_price):
        self.orders.append((ticker, count, max_price))
        return count


class RunOnceTest(unittest.TestCase):
    def setUp(self):
        self.path = os.path.join(tempfile.mkdtemp(), "ledger.json")
        self.k = FakeKalshi([kalshi_market("BOSNYK", "BOS", 55), kalshi_market("BOSNYK", "NYK", 47)])
        self.games = lambda: odds.parse_games([BOS_NYK])

    def run_bot(self, live):
        return run_once(self.k, self.games, Ledger(self.path), strategy.Settings(), live=live,
                        paper_bankroll=200, log=lambda *_: None, now=NOW)

    def test_paper_mode_never_places_orders(self):
        picks = self.run_bot(live=False)
        self.assertEqual(len(picks), 1)
        self.assertEqual(self.k.orders, [])
        self.assertEqual(len(Ledger(self.path).data["bets"]), 1)

    def test_live_mode_places_order_and_records_it(self):
        self.run_bot(live=True)
        self.assertEqual(len(self.k.orders), 1)
        ticker, count, price = self.k.orders[0]
        self.assertEqual((ticker, price), ("BOSNYK-BOS", 0.55))
        self.assertEqual(Ledger(self.path).data["bets"][0]["contracts"], count)

    def test_does_not_bet_the_same_game_twice(self):
        self.run_bot(live=True)
        self.run_bot(live=True)
        self.assertEqual(len(self.k.orders), 1)


if __name__ == "__main__":
    unittest.main()


class RiskProfileTest(unittest.TestCase):
    def test_default_is_conservative(self):
        self.assertEqual(strategy.Settings.from_dict({}), strategy.Settings())

    def test_profile_then_overrides(self):
        s = strategy.Settings.from_dict({"risk": "moderate", "max_stake": 20})
        self.assertEqual(s.kelly_fraction, 0.40)
        self.assertEqual(s.max_stake, 20)

    def test_each_level_bets_more(self):
        levels = [strategy.Settings.from_dict({"risk": r}) for r in ("conservative", "moderate", "aggressive")]
        for lo, hi in zip(levels, levels[1:]):
            self.assertGreater(hi.kelly_fraction, lo.kelly_fraction)
            self.assertGreater(hi.max_stake_pct, lo.max_stake_pct)
            self.assertGreater(hi.max_bets_per_week, lo.max_bets_per_week)
            self.assertLess(hi.min_edge, lo.min_edge)

    def test_every_level_keeps_the_safety_rails(self):
        for r in strategy.PROFILES:
            s = strategy.Settings.from_dict({"risk": r})
            self.assertGreater(s.min_edge, 0)
            self.assertLessEqual(s.kelly_fraction, 1.0)
            self.assertLessEqual(s.max_stake_pct, 0.15)
            self.assertGreaterEqual(s.fallback_min_edge, 0)

    def test_moderate_stakes_more_on_the_same_game(self):
        games = odds.parse_games([BOS_NYK])
        cs = contracts(kalshi_market("BOSNYK", "BOS", 55))
        stake = {r: strategy.candidates(cs, games, 500, strategy.Settings.from_dict({"risk": r}), NOW)[0].stake
                 for r in ("conservative", "moderate")}
        self.assertGreater(stake["moderate"], stake["conservative"])
