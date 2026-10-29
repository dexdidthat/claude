import unittest

from hoops_bot import strategy
from hoops_bot.simulate import simulate_run, summarize


class SimulateTest(unittest.TestCase):
    def run_sim(self, risk, edge_real, bankroll=500):
        s = strategy.Settings.from_dict({"risk": risk})
        r = simulate_run(s, bankroll, 4, s.max_bets_per_week, edge_real, runs=4000)
        return summarize(r, bankroll, 4)

    def test_real_edge_makes_money_on_average(self):
        self.assertGreater(self.run_sim("moderate", 1.0)["per_week"], 0)

    def test_no_edge_does_not_make_money(self):
        self.assertLess(self.run_sim("moderate", 0.0)["per_week"], 1.0)

    def test_more_risk_means_bigger_swings(self):
        con, agg = self.run_sim("conservative", 0.5), self.run_sim("aggressive", 0.5)
        self.assertGreater(agg["per_week"], con["per_week"])
        self.assertLess(agg["worst10"], con["worst10"])
        self.assertGreater(agg["p_down_25"], con["p_down_25"])

    def test_bigger_bankroll_earns_more_per_week(self):
        self.assertGreater(self.run_sim("moderate", 1.0, 1000)["per_week"],
                           self.run_sim("moderate", 1.0, 200)["per_week"])

    def test_deposits_are_not_counted_as_profit(self):
        s = strategy.Settings.from_dict({"risk": "conservative"})
        with_dep = summarize(simulate_run(s, 200, 4, 0, 0.0, weekly_deposit=50, runs=50), 200, 4)
        self.assertAlmostEqual(with_dep["per_week"], 0)
