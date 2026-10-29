"""NBA team names and the spellings different sources use for them."""

# full name -> aliases (abbreviations, city, nickname) in lower case
TEAMS = {
    "Atlanta Hawks": ["atl", "atlanta", "hawks"],
    "Boston Celtics": ["bos", "boston", "celtics"],
    "Brooklyn Nets": ["bkn", "brk", "bk", "brooklyn", "nets"],
    "Charlotte Hornets": ["cha", "chs", "charlotte", "hornets"],
    "Chicago Bulls": ["chi", "chicago", "bulls"],
    "Cleveland Cavaliers": ["cle", "cleveland", "cavaliers", "cavs"],
    "Dallas Mavericks": ["dal", "dallas", "mavericks", "mavs"],
    "Denver Nuggets": ["den", "denver", "nuggets"],
    "Detroit Pistons": ["det", "detroit", "pistons"],
    "Golden State Warriors": ["gsw", "gs", "golden state", "warriors"],
    "Houston Rockets": ["hou", "houston", "rockets"],
    "Indiana Pacers": ["ind", "indiana", "pacers"],
    "Los Angeles Clippers": ["lac", "la clippers", "los angeles c", "clippers"],
    "Los Angeles Lakers": ["lal", "la lakers", "los angeles l", "lakers"],
    "Memphis Grizzlies": ["mem", "memphis", "grizzlies"],
    "Miami Heat": ["mia", "miami", "heat"],
    "Milwaukee Bucks": ["mil", "milwaukee", "bucks"],
    "Minnesota Timberwolves": ["min", "minnesota", "timberwolves", "wolves"],
    "New Orleans Pelicans": ["nop", "no", "nor", "new orleans", "pelicans"],
    "New York Knicks": ["nyk", "ny", "new york", "knicks"],
    "Oklahoma City Thunder": ["okc", "oklahoma city", "thunder"],
    "Orlando Magic": ["orl", "orlando", "magic"],
    "Philadelphia 76ers": ["phi", "philadelphia", "76ers", "sixers"],
    "Phoenix Suns": ["phx", "pho", "phoenix", "suns"],
    "Portland Trail Blazers": ["por", "portland", "trail blazers", "blazers"],
    "Sacramento Kings": ["sac", "sacramento", "kings"],
    "San Antonio Spurs": ["sas", "sa", "san antonio", "spurs"],
    "Toronto Raptors": ["tor", "toronto", "raptors"],
    "Utah Jazz": ["uta", "utah", "jazz"],
    "Washington Wizards": ["was", "wsh", "washington", "wizards"],
}

_ABBREVS = {name: [a for a in aliases if len(a) <= 3] for name, aliases in TEAMS.items()}
_WORDS = {name: [a for a in aliases if len(a) > 3] for name, aliases in TEAMS.items()}


def team_from_ticker_suffix(suffix):
    """'BOS' (the last part of a Kalshi market ticker) -> 'Boston Celtics'."""
    s = suffix.lower()
    for name, abbrevs in _ABBREVS.items():
        if s in abbrevs:
            return name
    return None


def team_from_text(text):
    """Best team match for free text like 'Los Angeles L' or 'Boston'."""
    t = text.lower().strip()
    if t in (n.lower() for n in TEAMS):
        return next(n for n in TEAMS if n.lower() == t)
    # Longest alias first so "los angeles l" beats a bare city.
    best, best_len = None, 0
    for name, words in _WORDS.items():
        for w in words:
            if w in t and len(w) > best_len:
                best, best_len = name, len(w)
    if best is None:
        best = team_from_ticker_suffix(t)
    return best
