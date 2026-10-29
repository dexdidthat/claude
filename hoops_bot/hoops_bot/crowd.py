"""What the betting crowd on Reddit is picking, and how good they really are.

Reads the daily NBA pick threads on betting subreddits through Reddit's
official API, turns each comment into a pick ("Celtics ML" -> Boston), and
weights it by upvotes and by the poster's *tracked* record: every pick is
saved and graded against final scores, so a poster earns weight by winning
more often than the odds said they would, not by claiming to.

The bot never buys a contract because the crowd likes it. Every bet still
has to clear the price check; the crowd only changes the order bets are
taken in and nudges the stake. In "auto" mode the bot follows the crowd
until it has graded enough picks, then follows or fades them depending on
whether they actually beat the odds.
"""

import base64
import json
import math
import os
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .http import request_json
from .teams import TEAMS

TOKEN_URL = "https://www.reddit.com/api/v1/access_token"
API_URL = "https://oauth.reddit.com"
THREAD_TITLE = re.compile(r"\bnba\b.*\b(pick|picks|thread|potd|daily|today)\b|\b(pick|picks|daily|potd)\b.*\bnba\b", re.I)
TOTAL = re.compile(r"\b(over|under|o|u)\s?\d{3}(\.5)?\b", re.I)
SIDE_MARKER = re.compile(r"^\s*(ml\b|moneyline|[+-]\d+(\.5)?)", re.I)
FADE = re.compile(r"\b(fade|fading|against)\b", re.I)

# Abbreviations that are also everyday words.
_NOT_TEAMS = {"was", "min", "los angeles l", "los angeles c"}
# Each alias as a whole word/phrase, longest first so "los angeles lakers" wins over "lakers".
_ALIASES = sorted(((a, name) for name, al in TEAMS.items() for a in al + [name.lower()]
                   if len(a) > 2 and a not in _NOT_TEAMS),
                  key=lambda x: -len(x[0]))
_ALIAS_RE = re.compile(r"\b(" + "|".join(re.escape(a) for a, _ in _ALIASES) + r")\b", re.I)
_ALIAS_TEAM = {a: name for a, name in _ALIASES}

MIN_GRADED = 50  # graded picks needed before "auto" trusts the crowd's record


@dataclass
class Comment:
    author: str
    body: str
    score: int


def picks_in_text(text, games):
    """Teams a comment is backing. `games` maps team -> opponent for today's slate."""
    picks = []
    for line in re.split(r"[\n;]|(?<=[.!?])\s", text):
        if TOTAL.search(line) or FADE.search(line):
            continue
        found = []
        for m in _ALIAS_RE.finditer(line):
            team = _ALIAS_TEAM[m.group(1).lower()]
            if team in games and team not in (t for t, _ in found):
                found.append((team, line[m.end():]))
        for team, after in found:
            opponent_named = any(t == games[team] for t, _ in found)
            # "Celtics vs Knicks" is not a pick; "Celtics -5 vs Knicks" is.
            if opponent_named and not SIDE_MARKER.match(after):
                continue
            if team not in picks:
                picks.append(team)
    # A comment backing both sides of one game says nothing.
    return [t for t in picks if games[t] not in picks]


class CrowdTracker:
    """Saved crowd picks, graded once the games finish."""

    def __init__(self, path):
        self.path = path
        self.data = {"picks": []}
        if os.path.exists(path):
            with open(path) as f:
                self.data = json.load(f)

    def save(self):
        tmp = self.path + ".tmp"
        with open(tmp, "w") as f:
            json.dump(self.data, f, indent=2)
        os.replace(tmp, self.path)

    def add(self, author, team, opponent, start, fair_prob):
        key = (author, team, start.isoformat())
        if any((p["author"], p["team"], p["start"]) == key for p in self.data["picks"]):
            return
        self.data["picks"].append({"author": author, "team": team, "opponent": opponent,
                                   "start": start.isoformat(), "fair_prob": round(fair_prob, 4), "won": None})

    def grade(self, results):
        """`results` maps (team, start date 'YYYY-MM-DD') -> True if that team won."""
        for p in self.data["picks"]:
            if p["won"] is None:
                won = results.get((p["team"], p["start"][:10]))
                if won is not None:
                    p["won"] = won

    def record(self, author=None):
        """(graded picks, wins, wins the odds expected)."""
        g = [p for p in self.data["picks"] if p["won"] is not None and (author is None or p["author"] == author)]
        return len(g), sum(p["won"] for p in g), sum(p["fair_prob"] for p in g)

    def skill(self, author):
        """Weight for a poster: 1.0 when unknown, up to 3x for proven winners, down to 0.25."""
        n, wins, expected = self.record(author)
        if n == 0:
            return 1.0
        # Wins above expectation, shrunk toward zero until there's a decent sample.
        beat = (wins - expected) / (n + 20)
        return max(0.25, min(3.0, 1.0 + 8.0 * beat))

    def direction(self, mode):
        """+1 follow, -1 fade, 0 ignore."""
        if mode == "follow":
            return 1
        if mode == "fade":
            return -1
        if mode != "auto":
            return 0
        n, wins, expected = self.record()
        if n < MIN_GRADED:
            return 1
        return 1 if wins > expected else -1


def consensus(comments, games, tracker=None):
    """team -> (share of weighted support within its game, number of backers)."""
    weight, backers = {}, {}
    for c in comments:
        teams = picks_in_text(c.body, games)
        if not teams:
            continue
        w = math.log2(2 + max(c.score, 0)) * (tracker.skill(c.author) if tracker else 1.0)
        for t in teams:
            weight[t] = weight.get(t, 0) + w
            backers[t] = backers.get(t, 0) + 1
    out = {}
    for t in weight:
        total = weight[t] + weight.get(games[t], 0)
        out[t] = (weight[t] / total, backers[t])
    return out


def results_from_scores(events):
    """Odds API /scores response -> {(team, date): won}."""
    out = {}
    for ev in events:
        if not ev.get("completed") or not ev.get("scores"):
            continue
        s = {x["name"]: float(x["score"]) for x in ev["scores"]}
        if len(s) != 2:
            continue
        date = ev["commence_time"][:10]
        a, b = s
        out[(a, date)] = s[a] > s[b]
        out[(b, date)] = s[b] > s[a]
    return out


class RedditClient:
    """App-only access with a free 'script' app from https://www.reddit.com/prefs/apps."""

    def __init__(self, client_id, client_secret, user_agent="hoops-bot/0.2"):
        self.client_id, self.client_secret, self.user_agent = client_id, client_secret, user_agent
        self._token = None

    def _auth(self):
        if self._token is None:
            basic = base64.b64encode(f"{self.client_id}:{self.client_secret}".encode()).decode()
            import urllib.parse
            import urllib.request
            req = urllib.request.Request(
                TOKEN_URL, data=urllib.parse.urlencode({"grant_type": "client_credentials"}).encode(),
                headers={"Authorization": f"Basic {basic}", "User-Agent": self.user_agent})
            with urllib.request.urlopen(req, timeout=20) as r:
                self._token = json.loads(r.read())["access_token"]
        return {"Authorization": f"bearer {self._token}", "User-Agent": self.user_agent}

    def _get(self, path, params=None):
        return request_json("GET", API_URL + path, params=params, headers=self._auth())

    def todays_threads(self, subreddit, now):
        listing = self._get(f"/r/{subreddit}/new", {"limit": 100})
        cutoff = now - timedelta(hours=30)
        for child in listing.get("data", {}).get("children", []):
            post = child["data"]
            created = datetime.fromtimestamp(post["created_utc"], tz=timezone.utc)
            if created >= cutoff and THREAD_TITLE.search(post.get("title", "")):
                yield post["id"]

    def comments(self, post_id):
        data = self._get(f"/comments/{post_id}", {"limit": 500, "depth": 2, "sort": "top"})
        out = []

        def walk(children):
            for ch in children:
                if ch.get("kind") != "t1":
                    continue
                d = ch["data"]
                if d.get("author") not in (None, "[deleted]", "AutoModerator"):
                    out.append(Comment(d["author"], d.get("body", ""), int(d.get("score", 0))))
                replies = d.get("replies")
                if isinstance(replies, dict):
                    walk(replies["data"]["children"])

        if isinstance(data, list) and len(data) > 1:
            walk(data[1]["data"]["children"])
        return out

    def crowd_comments(self, subreddits, now):
        out = []
        for sub in subreddits:
            for post_id in self.todays_threads(sub, now):
                out += self.comments(post_id)
        return out
