"""Command line: python -m hoops_bot {scan,run,loop,status,crowd,simulate,sweep}."""

import argparse
import os
import sys
import time
import tomllib
from datetime import datetime, timezone

from . import crowd, odds, strategy
from .bot import run_once
from .kalshi import DEMO_URL, PROD_URL, KalshiClient
from .ledger import Ledger
from .simulate import simulate, sweep


def load_config(path):
    cfg = {}
    if path and os.path.exists(path):
        with open(path, "rb") as f:
            cfg = tomllib.load(f)
    k = cfg.setdefault("kalshi", {})
    k["key_id"] = os.environ.get("KALSHI_KEY_ID", k.get("key_id"))
    k["private_key_path"] = os.environ.get("KALSHI_PRIVATE_KEY_PATH", k.get("private_key_path"))
    cfg.setdefault("odds", {})["api_key"] = os.environ.get("ODDS_API_KEY", cfg.get("odds", {}).get("api_key"))
    c = cfg.setdefault("crowd", {})
    c["reddit_client_id"] = os.environ.get("REDDIT_CLIENT_ID", c.get("reddit_client_id"))
    c["reddit_client_secret"] = os.environ.get("REDDIT_CLIENT_SECRET", c.get("reddit_client_secret"))
    return cfg


def make_crowd(cfg):
    """(comment source, tracker), or (None, None) when Reddit isn't set up."""
    c = cfg["crowd"]
    tracker = crowd.CrowdTracker(c.get("tracker", "crowd-picks.json"))
    if not (c.get("reddit_client_id") and c.get("reddit_client_secret")):
        return None, tracker
    reddit = crowd.RedditClient(c["reddit_client_id"], c["reddit_client_secret"])
    subs = c.get("subreddits", ["sportsbook", "sportsbetting"])
    return (lambda now: reddit.crowd_comments(subs, now)), tracker


def make_kalshi(cfg):
    k = cfg["kalshi"]
    url = PROD_URL if k.get("environment", "demo") == "prod" else DEMO_URL
    pem = None
    if k.get("key_id") and k.get("private_key_path"):
        with open(os.path.expanduser(k["private_key_path"]), "rb") as f:
            pem = f.read()
    return KalshiClient(k.get("key_id"), pem, url)


def main(argv=None):
    ap = argparse.ArgumentParser(prog="hoops_bot", description=__doc__)
    ap.add_argument("--config", default="config.toml")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("scan", help="show today's picks without betting")
    run = sub.add_parser("run", help="one pass: pick and bet (paper unless --live)")
    loop = sub.add_parser("loop", help="run every few hours, forever")
    for p in (run, loop):
        p.add_argument("--live", action="store_true", help="place real orders")
    loop.add_argument("--every-hours", type=float, default=4)
    sub.add_parser("status", help="show the bets placed so far")
    sub.add_parser("crowd", help="what Reddit is picking today, and who has the best tracked record")
    sim = sub.add_parser("simulate", help="what a month could look like")
    sim.add_argument("--bankroll", type=float, default=200)
    sim.add_argument("--weeks", type=int, default=4)
    sim.add_argument("--deposit", type=float, default=0, help="added every week")
    sim.add_argument("--risk", choices=list(strategy.PROFILES), help="override the config's risk level")
    sub.add_parser("sweep", help="compare risk levels at several bankroll sizes")
    args = ap.parse_args(argv)

    cfg = load_config(args.config)
    strat = dict(cfg.get("strategy", {}))
    if getattr(args, "risk", None):
        strat = {"risk": args.risk}
    if "mode" in cfg["crowd"]:
        strat.setdefault("crowd_mode", cfg["crowd"]["mode"])
    settings = strategy.Settings.from_dict(strat)
    paper_bankroll = cfg.get("run", {}).get("paper_bankroll", 200.0)

    if args.cmd == "simulate":
        simulate(settings, args.bankroll, args.weeks, args.deposit)
        return 0
    if args.cmd == "sweep":
        sweep()
        return 0

    live = getattr(args, "live", False)
    if live:
        if not cfg.get("run", {}).get("allow_live"):
            sys.exit("Live trading is off. Set allow_live = true under [run] in the config first.")
        if not (cfg["kalshi"].get("key_id") and cfg["kalshi"].get("private_key_path")):
            sys.exit("Live trading needs KALSHI_KEY_ID and KALSHI_PRIVATE_KEY_PATH.")
    env = cfg["kalshi"].get("environment", "demo")
    ledger = Ledger(cfg.get("run", {}).get("ledger", f"ledger-{'live-' + env if live else 'paper'}.json"))

    if args.cmd == "status":
        bets = ledger.data["bets"]
        for b in bets:
            print(f"{b['time'][:16]}  {b['contracts']:>3} x {b['team']:<24} @ ${b['price']:.2f}  "
                  f"fair {b['fair_prob']:.0%}  cost ${b['cost']:.2f}  {'LIVE' if b['live'] else 'paper'}")
        for p in ledger.data.get("parlays", []):
            legs = " + ".join(l["team"] for l in p["legs"])
            kind = "placed" if p["placed"] else "suggested"
            print(f"{p['time'][:16]}  parlay {legs}  hits {p['fair_prob']:.0%}  max ${p['max_price']:.2f}  "
                  f"cost ${p['cost']:.2f}  {kind}")
        print(f"{len(bets)} bet(s), {len(ledger.data.get('parlays', []))} parlay(s), ${ledger.staked():.2f} staked")
        return 0

    if not cfg["odds"].get("api_key"):
        sys.exit("Set ODDS_API_KEY (free key at https://the-odds-api.com).")
    kalshi = make_kalshi(cfg)
    fetch = lambda: odds.fetch_games(cfg["odds"]["api_key"])
    scores = lambda: odds.fetch_scores(cfg["odds"]["api_key"])
    crowd_source, tracker = make_crowd(cfg)

    if args.cmd == "crowd":
        now = datetime.now(timezone.utc)
        if crowd_source:
            from .bot import read_crowd
            consensus, _ = read_crowd(fetch(), settings, now, crowd_source, tracker, scores, print)
            for team, (share, n) in sorted(consensus.items(), key=lambda x: -x[1][1]):
                print(f"  {team:<24} {share:>4.0%} of the support in its game, {n} backers")
        else:
            print("Reddit isn't set up (see README: Crowd picks). Showing saved records only.")
        authors = {p["author"] for p in tracker.data["picks"]}
        board = sorted(((tracker.skill(a), *tracker.record(a), a) for a in authors), reverse=True)
        print("\nBest tracked posters (weight, graded picks, wins, wins the odds expected):")
        for w, n, wins, exp, a in [b for b in board if b[1] >= 5][:15]:
            print(f"  {a:<24} x{w:.2f}  {wins}-{n - wins}  expected {exp:.1f}")
        return 0

    if args.cmd == "scan":
        now = datetime.now(timezone.utc)
        bankroll = kalshi.balance() if kalshi.can_trade else paper_bankroll
        picks = strategy.candidates(kalshi.nba_contracts(), fetch(), bankroll, settings, now)
        for p in picks:
            print(f"{p.team:<24} vs {p.opponent:<24} @ ${p.price:.2f}  fair {p.fair_prob:.0%}  "
                  f"edge {p.edge * 100:+.1f}c  stake ${p.stake:.2f}")
        print(f"{len(picks)} pick(s)")
        return 0

    while True:
        try:
            run_once(kalshi, fetch, ledger, settings, live, paper_bankroll,
                     crowd_source=crowd_source, tracker=tracker, fetch_scores=scores)
        except Exception as e:  # keep the loop alive through API hiccups
            print(f"error: {e}", file=sys.stderr)
            if args.cmd == "run":
                return 1
        if args.cmd == "run":
            return 0
        time.sleep(args.every_hours * 3600)


if __name__ == "__main__":
    sys.exit(main())
