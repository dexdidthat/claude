"""One pass of the bot: fetch prices, choose bets, place them (or pretend to)."""

from datetime import datetime, timezone

from . import strategy


def run_once(kalshi, fetch_games, ledger, settings, live, paper_bankroll, log=print, now=None):
    now = now or datetime.now(timezone.utc)
    if live:
        bankroll = kalshi.balance()  # cash only; open bets come back when they settle
        ledger.set_start_bankroll(bankroll)
    else:
        # Paper bets aren't settled, so their cost stays out of the bankroll.
        bankroll = paper_bankroll - sum(b["cost"] for b in ledger.data["bets"])
        ledger.set_start_bankroll(paper_bankroll)

    games = fetch_games()
    contracts = kalshi.nba_contracts()
    log(f"{now:%a %b %d %H:%M} UTC | bankroll ${bankroll:,.2f} | "
        f"{len(games)} games with odds, {len(contracts)} Kalshi contracts")

    picks, note = strategy.choose(contracts, games, bankroll, ledger.start_bankroll, ledger, settings, now)
    log(note)
    for p in picks:
        log(f"  {'BUY ' if live else 'PAPER'} {p.count} x {p.team} to beat {p.opponent} "
            f"@ ${p.price:.2f} (fair {p.fair_prob:.0%}, edge {p.edge * 100:+.1f}c) "
            f"cost ${p.stake:.2f} -> pays ${p.payout_if_win:.2f} if they win | {p.ticker}")
        filled = kalshi.buy_yes(p.ticker, p.count, p.price) if live else p.count
        if live and filled < p.count:
            log(f"    filled {filled} of {p.count} (price moved)")
        ledger.record(p, filled, live, now)
        ledger.save()
    if not picks:
        ledger.save()
    return picks
