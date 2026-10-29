"""Monte Carlo of a month of betting, to set expectations before funding."""

import random
from statistics import quantiles

from .strategy import kelly, taker_fee


def simulate_month(settings, bankroll, true_edge, weeks=4, bets_per_week=2, runs=20000, seed=1):
    """Final bankrolls after `weeks` of betting.

    Each bet's price is drawn from the range the strategy allows. The bot
    *believes* it has `settings.min_edge` (that's what it sizes on); the team
    really wins with probability price + fee + `true_edge`.
    """
    rng = random.Random(seed)
    results = []
    for _ in range(runs):
        b = bankroll
        for _ in range(weeks * bets_per_week):
            price = rng.uniform(settings.min_prob - 0.02, settings.max_price)
            cost = price + taker_fee(price)
            believed = min(0.99, cost + settings.min_edge)
            frac = min(settings.kelly_fraction * kelly(believed, cost), settings.max_stake_pct)
            stake = max(min(frac * b, settings.max_stake), settings.min_stake)
            count = int(stake // cost)
            if count < 1 or count * cost > b:
                continue
            won = rng.random() < min(0.99, cost + true_edge)
            b += count * (1 - cost) if won else -count * cost
        results.append(b)
    return results


def simulate(settings, bankroll):
    print(f"Starting bankroll ${bankroll:,.0f}, 4 weeks, ~2 bets a week, 20,000 simulated months\n")
    print(f"{'if the real edge is':<28}{'worst 10%':>11}{'median':>10}{'best 10%':>11}{'chance of loss':>16}")
    for label, e in [("+3c (strategy works)", 0.03), ("+1c (works a little)", 0.01),
                     ("0 (no real edge)", 0.0), ("-2c (we're the sucker)", -0.02)]:
        r = simulate_month(settings, bankroll, e)
        q = quantiles(r, n=10)
        lost = sum(x < bankroll for x in r) / len(r)
        print(f"{label:<28}{q[0]:>11,.2f}{q[4]:>10,.2f}{q[8]:>11,.2f}{lost:>16.0%}")
