"""Monte Carlo of weeks of betting, to set expectations before funding."""

import random
from dataclasses import replace
from statistics import mean, quantiles

from .strategy import PROFILES, Settings, kelly, taker_fee


def simulate_run(settings, bankroll, weeks=4, bets_per_week=2, edge_real=1.0,
                 weekly_deposit=0.0, runs=20000, seed=1):
    """Final bankrolls (minus deposits) after `weeks` of betting.

    For each bet the bot *thinks* it has an edge of at least `min_edge`
    (most bets just above it, a few well above) and sizes on that. Only
    `edge_real` of that edge is real: 1.0 means the sportsbook consensus is
    exactly right, 0 means the bot has no advantage at all.
    """
    rng = random.Random(seed)
    results = []
    for _ in range(runs):
        b = bankroll
        for _ in range(weeks):
            b += weekly_deposit
            for _ in range(bets_per_week):
                price = rng.uniform(settings.min_prob - 0.02, settings.max_price)
                cost = price + taker_fee(price)
                believed = min(cost + settings.min_edge + rng.expovariate(1 / 0.02), 0.99)
                frac = min(settings.kelly_fraction * kelly(believed, cost), settings.max_stake_pct)
                stake = max(min(frac * b, settings.max_stake), settings.min_stake)
                count = int(stake // cost)
                if count < 1 or count * cost > b:
                    continue
                true_p = cost + (believed - cost) * edge_real
                b += count * (1 - cost) if rng.random() < true_p else -count * cost
        results.append(b - weekly_deposit * weeks)
    return results


def summarize(results, bankroll, weeks):
    q = quantiles(results, n=10)
    profit = mean(results) - bankroll
    return {
        "per_week": profit / weeks,
        "worst10": q[0] - bankroll,
        "median": q[4] - bankroll,
        "best10": q[8] - bankroll,
        "p_loss": sum(r < bankroll for r in results) / len(results),
        "p_down_25": sum(r < bankroll * 0.75 for r in results) / len(results),
    }


def _row(label, s):
    return (f"{label:<34}{s['per_week']:>+9.2f}{s['worst10']:>+10.0f}{s['median']:>+9.0f}"
            f"{s['best10']:>+9.0f}{s['p_loss']:>8.0%}{s['p_down_25']:>9.0%}")


HEADER = (f"{'':<34}{'avg/wk':>9}{'bad mo':>10}{'typical':>9}{'good mo':>9}"
          f"{'P(loss)':>8}{'P(-25%)':>9}")


def simulate(settings, bankroll, weeks=4, weekly_deposit=0.0):
    bets = settings.max_bets_per_week
    print(f"${bankroll:,.0f} bankroll, {weeks} weeks, up to {bets} bets/week"
          + (f", +${weekly_deposit:,.0f}/week deposited" if weekly_deposit else "")
          + ". Dollar figures are profit.\n")
    print(HEADER)
    for label, real in [("if the edge is fully real", 1.0), ("if half of it is real", 0.5),
                        ("if there's no real edge", 0.0)]:
        r = simulate_run(settings, bankroll, weeks, bets, real, weekly_deposit)
        print(_row(label, summarize(r, bankroll, weeks)))


def sweep(bankrolls=(200, 500, 1000, 2500), weeks=4, edge_real=0.5):
    """Every risk profile at several bankroll sizes."""
    print(f"{weeks} weeks, assuming half the edge the bot sees is real. Dollar figures are profit.\n")
    for bankroll in bankrolls:
        print(f"${bankroll:,} bankroll")
        print(HEADER)
        for name, overrides in PROFILES.items():
            s = replace(Settings(), **overrides)
            r = simulate_run(s, bankroll, weeks, s.max_bets_per_week, edge_real, runs=10000)
            print(_row(f"  {name}", summarize(r, bankroll, weeks)))
        print()
