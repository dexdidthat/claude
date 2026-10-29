"""One pass of the bot: fetch prices, choose bets, place them (or pretend to)."""

from datetime import datetime, timedelta, timezone

from . import crowd as crowd_mod
from . import strategy


def read_crowd(games, settings, now, crowd_source, tracker, fetch_scores, log):
    """(team -> (support share, backers), direction) from today's Reddit threads."""
    slate = [g for g in games if now <= g.start <= now + timedelta(hours=settings.hours_ahead)]
    opponents = {t: o for g in slate for t in g.fair for o in g.fair if o != t}
    by_team = {t: g for g in slate for t in g.fair}
    comments = crowd_source(now)
    if fetch_scores:
        tracker.grade(crowd_mod.results_from_scores(fetch_scores()))
    for c in comments:
        for team in crowd_mod.picks_in_text(c.body, opponents):
            g = by_team[team]
            tracker.add(c.author, team, opponents[team], g.start, g.fair[team])
    tracker.save()

    consensus = crowd_mod.consensus(comments, opponents, tracker)
    direction = tracker.direction(settings.crowd_mode)
    n, wins, expected = tracker.record()
    verb = {1: "following", -1: "fading", 0: "ignoring"}[direction]
    log(f"crowd: {len(comments)} comments, picks on {len(consensus)} teams; {verb} the crowd "
        f"(graded record {wins}-{n - wins}, odds expected {expected:.1f} wins)")
    return consensus, direction


def run_once(kalshi, fetch_games, ledger, settings, live, paper_bankroll, log=print, now=None,
             crowd_source=None, tracker=None, fetch_scores=None):
    now = now or datetime.now(timezone.utc)
    if live:
        bankroll = kalshi.balance()  # cash only; open bets come back when they settle
        ledger.set_start_bankroll(bankroll)
    else:
        # Paper bets aren't settled, so their cost stays out of the bankroll.
        bankroll = paper_bankroll - ledger.staked()
        ledger.set_start_bankroll(paper_bankroll)

    games = fetch_games()
    contracts = kalshi.nba_contracts()
    log(f"{now:%a %b %d %H:%M} UTC | bankroll ${bankroll:,.2f} | "
        f"{len(games)} games with odds, {len(contracts)} Kalshi contracts")

    crowd, direction = None, 0
    if crowd_source and tracker and settings.crowd_mode != "off":
        try:
            crowd, direction = read_crowd(games, settings, now, crowd_source, tracker, fetch_scores, log)
        except Exception as e:  # the crowd is a bonus; never let it stop the bot
            log(f"crowd unavailable ({e}); going on without it")

    picks, note = strategy.choose(contracts, games, bankroll, ledger.start_bankroll, ledger, settings, now,
                                  crowd, direction)
    log(note)
    for p in picks:
        backing = f" | crowd {p.crowd_share:.0%} of {p.crowd_backers}" if p.crowd_share is not None else ""
        log(f"  {'BUY ' if live else 'PAPER'} {p.count} x {p.team} to beat {p.opponent} "
            f"@ ${p.price:.2f} (fair {p.fair_prob:.0%}, edge {p.edge * 100:+.1f}c) "
            f"cost ${p.stake:.2f} -> pays ${p.payout_if_win:.2f} if they win{backing} | {p.ticker}")
        filled = kalshi.buy_yes(p.ticker, p.count, p.price) if live else p.count
        if live and filled < p.count:
            log(f"    filled {filled} of {p.count} (price moved)")
        ledger.record(p, filled, live, now)

    parlay = strategy.choose_parlay(contracts, games, bankroll, ledger.start_bankroll, ledger, settings, now,
                                    crowd, direction)
    if parlay:
        what = (f"{parlay.count} x parlay {parlay.describe()} | hits {parlay.fair_prob:.0%} of the time | "
                f"pay at most ${parlay.max_price:.2f} per contract (~${parlay.stake:.2f}, pays ${parlay.payout_if_win:.2f})")
        if live:
            # Kalshi parlays go through a quote request we haven't verified yet: suggest, don't place.
            log(f"  PARLAY IDEA (place it yourself in the Kalshi app, only at or under the max price): {what}")
        else:
            log(f"  PAPER {what}")
        ledger.record_parlay(parlay, placed=not live, live=live, now=now)
    ledger.save()
    return picks
