import unittest

from hoops_bot import odds
from tests.fixtures import odds_event


class DevigTest(unittest.TestCase):
    def test_removes_the_vig(self):
        p = odds.devig([1.91, 1.91])
        self.assertAlmostEqual(p[0], 0.5)
        self.assertAlmostEqual(sum(p), 1.0)

    def test_favourite_gets_higher_probability(self):
        fav, dog = odds.devig([1.50, 2.70])
        self.assertGreater(fav, dog)
        self.assertAlmostEqual(fav + dog, 1.0)


class FairProbabilityTest(unittest.TestCase):
    def test_consensus_from_all_books(self):
        games = odds.parse_games([odds_event("Boston Celtics", "New York Knicks", 1.50, 2.70)])
        self.assertEqual(len(games), 1)
        g = games[0]
        self.assertEqual(g.books, 4)
        self.assertAlmostEqual(g.fair["Boston Celtics"], 2.70 / (2.70 + 1.50), places=6)
        self.assertAlmostEqual(sum(g.fair.values()), 1.0)

    def test_sharp_book_outweighs_soft_books(self):
        ev = odds_event("Boston Celtics", "New York Knicks", 1.80, 2.10, books=("draftkings", "fanduel"))
        ev["bookmakers"].append({"key": "pinnacle", "markets": [{"key": "h2h", "outcomes": [
            {"name": "Boston Celtics", "price": 1.70}, {"name": "New York Knicks", "price": 2.25}]}]})
        p = odds.parse_games([ev])[0].fair["Boston Celtics"]
        soft = odds.devig([1.80, 2.10])[0]
        sharp = odds.devig([1.70, 2.25])[0]
        self.assertGreater(p, (soft * 2 + sharp) / 3)  # more than an equal-weight average
        self.assertLess(p, sharp)

    def test_stale_outlier_book_is_ignored(self):
        ev = odds_event("Boston Celtics", "New York Knicks", 1.50, 2.70)
        ev["bookmakers"].append({"key": "stalebook", "markets": [{"key": "h2h", "outcomes": [
            {"name": "Boston Celtics", "price": 3.00}, {"name": "New York Knicks", "price": 1.40}]}]})
        g = odds.parse_games([ev])[0]
        self.assertEqual(g.books, 4)

    def test_game_without_odds_is_skipped(self):
        ev = odds_event("Boston Celtics", "New York Knicks", 1.5, 2.7, books=())
        self.assertEqual(odds.parse_games([ev]), [])


if __name__ == "__main__":
    unittest.main()
