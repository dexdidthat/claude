from datetime import datetime, timedelta, timezone

# A Saturday evening, so the weekly-minimum fallback is allowed to kick in.
NOW = datetime(2026, 10, 31, 15, 0, tzinfo=timezone.utc)
TIP = NOW + timedelta(hours=8)


def odds_event(home, away, home_odds, away_odds, books=("pinnacle", "draftkings", "fanduel", "betmgm")):
    return {
        "home_team": home,
        "away_team": away,
        "commence_time": TIP.isoformat().replace("+00:00", "Z"),
        "bookmakers": [
            {"key": b, "markets": [{"key": "h2h", "outcomes": [
                {"name": home, "price": home_odds}, {"name": away, "price": away_odds}]}]}
            for b in books
        ],
    }


def kalshi_market(event, suffix, yes_ask_cents, sub_title=""):
    return {
        "ticker": f"{event}-{suffix}",
        "event_ticker": event,
        "status": "active",
        "yes_ask": yes_ask_cents,
        "yes_sub_title": sub_title,
        "close_time": (TIP + timedelta(hours=3)).isoformat().replace("+00:00", "Z"),
    }
