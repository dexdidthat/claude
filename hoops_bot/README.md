# Hoops Bot

Bets on NBA games automatically through **Kalshi**, a CFTC-regulated
exchange that is legal in most US states and, unlike DraftKings or
FanDuel, has an official API for automated trading. A Kalshi "Celtics win"
contract costs between 1c and 99c and pays $1 if the Celtics win.

## How it picks bets

1. **Fair odds.** It pulls moneylines from many sportsbooks (The Odds API),
   strips out each book's margin, and averages them, weighting sharp books
   like Pinnacle 3x and dropping stale outliers.
2. **Find mispricing.** It compares that fair win probability with Kalshi's
   price. A team the books make 64% to win, selling for 55c, is
   underpriced by 9c, or about 7c after Kalshi's fee.
3. **Filter for likely winners that still pay.** It only backs teams with at
   least a 45% fair chance, and pays at most 80c (so a win returns at least 25%).
   It needs at least a 3c edge after fees.
4. **Rank and size.** It ranks bets by expected bankroll growth, stakes a
   quarter of the Kelly amount, and caps each bet at 5% of the bankroll
   (and $50). It places one bet per game and at most 3 bets a week.
5. **Weekly minimum.** If no bet has gone in by Saturday, it places one
   minimum-stake ($1) bet on the best break-even-or-better game. If every
   price is a losing bet, it skips the week rather than lose on purpose.
6. **Stop loss.** It stops betting if the bankroll falls 40% below where it started.

Orders are immediate-or-cancel limit orders at the price it saw, so it
never pays more than it calculated or leaves orders sitting on the book.

## Parlays

On `moderate` (1 a week) and `aggressive` (2 a week) the bot also builds a
small 2-leg parlay. It only uses legs that already beat their own price,
from different games, and picks the likeliest pair that still hits at
least 30% of the time (about a 3x payout). It also works out the most a
parlay is worth paying, which is the fair price minus a 3c edge after fees.
The parlay stakes half of a typical single bet.

Kalshi sells parlays ("combos") through a quote-request system, not the
normal order book. That flow couldn't be tested here, so in live mode
the bot **suggests** the parlay with its maximum price and you place it in
the Kalshi app, only if the quote is at or under that price. Paper mode
records it as if it filled at the maximum price, which flatters paper
results slightly. Placing parlays automatically is the next step once it's
verified on the demo site.

Parlays don't improve the edge. They concentrate it: if both legs are
underpriced the parlay is too, but it loses about 70% of the time. They're
kept small for that reason.

## Crowd picks (Reddit)

The bot reads the daily NBA pick threads on r/sportsbook and r/sportsbetting
(configurable) through Reddit's official API. It turns comments like
"Celtics ML" or "Knicks +6" into picks, weights each by upvotes, and adds
up what share of each game's support goes to each side. Totals, "fade X"
comments and plain matchup mentions are ignored.

**Proven bettors count more.** Every pick is saved to `crowd-picks.json`
and graded against final scores. A poster who wins more often than the
odds said they would earns up to 3x weight. One who wins less drops to
0.25x. Self-reported records are ignored, because only tracked ones count.

**The crowd never overrides the price.** A bet still has to clear the
price check. Crowd support only reorders bets that already qualify and
changes their stake by up to 25%, still within the per-bet cap. A strongly
backed team can jump ahead of a slightly better price, but not ahead of a
much better one.

**Follow or fade?** Public bettors have historically lost more than they
win, and some bettors profit by betting against them. `mode = "auto"`
follows the crowd until 50 of its picks are graded. After that it follows
if the crowd has beaten the odds and bets against it if not. Run
`python -m hoops_bot crowd` to see today's consensus and the best tracked
posters.

Facebook groups aren't supported. They need a logged-in account, Meta
doesn't allow scraping them, and there's no API for group posts.

## Risk levels

Set `risk` in `config.toml`. The example config uses `moderate`.

| | conservative | moderate | aggressive |
|---|---|---|---|
| Edge needed after fees | 3c | 2.5c | 2c |
| Share of the Kelly stake | 25% | 40% | 60% |
| Most on one game | 5% | 8% | 12% |
| Bets per week, at most | 3 | 5 | 8 |
| Teams it will back | 45%+ to win, up to 80c | 40%+, up to 82c | 38%+, up to 85c |

No level makes a single bet better. They change how much is bet and how
often, so the average week grows along with the swings. Assuming half the
edge the bot sees is real (`python -m hoops_bot sweep`), over 4 weeks:

| Bankroll | Level | Avg profit/week | Bad month (worst 10%) | Good month (best 10%) | Down 25%+ |
|---|---|---|---|---|---|
| $500 | conservative | +$2 | -$48 | +$64 | 0% |
| $500 | moderate | +$5 | -$85 | +$129 | 3% |
| $500 | aggressive | +$10 | -$141 | +$247 | 13% |
| $1,000 | moderate | +$8 | -$147 | +$211 | 2% |
| $2,500 | aggressive | +$35 | -$560 | +$868 | 8% |

About 42-44% of months lose money at every level. If the bot has no real
edge, every level averages about $0 a week and aggressive ends a month down
25% or more one time in five.

Aggressive also assumes it finds 8 good bets a week. In practice Kalshi
prices sit close to the sportsbooks, so there may be far fewer, and the
real numbers come out lower. Paper trade a couple of weeks and check
`status` to see how many bets really qualify.

Try your own numbers: `python -m hoops_bot simulate --bankroll 500 --deposit 50 --risk moderate`.

## Setup

```bash
cd hoops_bot
pip install -r requirements.txt
cp config.example.toml config.toml
```

1. **Odds key:** sign up free at https://the-odds-api.com and put the key in `config.toml`.
2. **Reddit (optional):** create a free "script" app at
   https://www.reddit.com/prefs/apps and put its id and secret under `[crowd]`.
3. **Paper trade first** (no Kalshi account needed; market data is public):
   ```bash
   python -m hoops_bot scan          # what it would buy right now
   python -m hoops_bot run           # one pass, records paper bets to ledger-paper.json
   python -m hoops_bot status
   ```
4. **Kalshi demo (fake money):** make an account at https://demo.kalshi.co,
   create an API key under Account → API Keys, and save the private key as
   `~/kalshi.pem`. Set `key_id`, keep `environment = "demo"`, set `allow_live = true`, then:
   ```bash
   python -m hoops_bot run --live
   ```
5. **Real money:** create a key on kalshi.com, fund the account, set
   `environment = "prod"` with the new key, and leave it running:
   ```bash
   python -m hoops_bot loop --live --every-hours 4
   ```
   You can also run `python -m hoops_bot run --live` from cron a few times a day.
   It needs a machine that stays on, such as a home computer, a Raspberry Pi
   or a $5 VPS.

## Tests

```bash
python -m unittest discover -s tests -t .
```

The tests cover de-vigging, the fee schedule, Kelly sizing, every filter
and limit, request signing (checked against a real RSA key), the order
body, and that paper mode never sends an order. They also cover reading
picks from comments, grading posters, follow/fade switching, the crowd's
limits on ranking and stakes, parlay building and caps, and that a Reddit
outage doesn't stop the bot.
