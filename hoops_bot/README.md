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

## Expectations

`python -m hoops_bot simulate` runs 20,000 simulated months:

```
if the real edge is           worst 10%    median   best 10%  chance of loss
+3c (strategy works)             190.56    201.41     212.55             42%
0 (no real edge)                 188.79    200.02     211.65             50%
```

Even when the strategy works, a month is mostly noise. Its edge only
shows over hundreds of bets. Kalshi prices are usually close to the
sportsbook consensus, so expect few qualifying bets. That is the filter
doing its job. Only fund it with money you can lose.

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
