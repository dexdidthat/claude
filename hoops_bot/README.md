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

**Why no parlays:** every leg of a parlay carries its own margin, so parlay
odds are worse than the legs bet separately. They pay more when they hit
only because they hit far less often. Straight bets with a real edge are
the efficient choice.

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
2. **Paper trade first** (no Kalshi account needed; market data is public):
   ```bash
   python -m hoops_bot scan          # what it would buy right now
   python -m hoops_bot run           # one pass, records paper bets to ledger-paper.json
   python -m hoops_bot status
   ```
3. **Kalshi demo (fake money):** make an account at https://demo.kalshi.co,
   create an API key under Account → API Keys, and save the private key as
   `~/kalshi.pem`. Set `key_id`, keep `environment = "demo"`, set `allow_live = true`, then:
   ```bash
   python -m hoops_bot run --live
   ```
4. **Real money:** create a key on kalshi.com, fund the account, set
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
body, and that paper mode never sends an order.
