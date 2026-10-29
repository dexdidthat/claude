import os
import tempfile
import unittest
from datetime import datetime, timezone

from hoops_bot import crowd
from hoops_bot.crowd import Comment, CrowdTracker, picks_in_text

SLATE = {
    "Boston Celtics": "New York Knicks", "New York Knicks": "Boston Celtics",
    "Los Angeles Lakers": "Golden State Warriors", "Golden State Warriors": "Los Angeles Lakers",
    "Miami Heat": "Orlando Magic", "Orlando Magic": "Miami Heat",
}
START = datetime(2026, 10, 31, 23, 0, tzinfo=timezone.utc)


class PickParsingTest(unittest.TestCase):
    def picks(self, text):
        return picks_in_text(text, SLATE)

    def test_simple_picks(self):
        self.assertEqual(self.picks("Celtics ML is free money"), ["Boston Celtics"])
        self.assertEqual(self.picks("Taking GSW +4.5 tonight"), ["Golden State Warriors"])

    def test_one_pick_per_line(self):
        self.assertEqual(self.picks("Celtics ML\nLakers -3"), ["Boston Celtics", "Los Angeles Lakers"])

    def test_matchup_mention_is_not_a_pick(self):
        self.assertEqual(self.picks("Celtics vs Knicks should be a good one"), [])

    def test_side_marker_decides_matchup(self):
        self.assertEqual(self.picks("Knicks +6 vs Celtics"), ["New York Knicks"])

    def test_totals_and_fades_are_skipped(self):
        self.assertEqual(self.picks("Celtics Knicks over 221.5"), [])
        self.assertEqual(self.picks("Fade the Lakers"), [])

    def test_both_sides_cancel(self):
        self.assertEqual(self.picks("Celtics ML. Knicks +6"), [])

    def test_teams_not_playing_are_ignored(self):
        self.assertEqual(self.picks("Nuggets ML"), [])

    def test_common_words_are_not_teams(self):
        self.assertEqual(self.picks("It was a min bet"), [])


class ConsensusTest(unittest.TestCase):
    def test_upvoted_picks_count_more(self):
        comments = [Comment("a", "Celtics ML", 50), Comment("b", "Knicks +6", 0)]
        c = crowd.consensus(comments, SLATE)
        self.assertGreater(c["Boston Celtics"][0], 0.7)
        self.assertAlmostEqual(c["Boston Celtics"][0] + c["New York Knicks"][0], 1.0)
        self.assertEqual(c["Boston Celtics"][1], 1)

    def test_proven_posters_count_more(self):
        t = CrowdTracker(os.path.join(tempfile.mkdtemp(), "c.json"))
        for i in range(40):
            t.data["picks"].append({"author": "sharp", "team": "X", "opponent": "Y", "start": f"2026-01-{i % 28 + 1:02d}",
                                    "fair_prob": 0.5, "won": i % 10 < 7})
        comments = [Comment("sharp", "Knicks +6", 1), Comment("random", "Celtics ML", 1)]
        self.assertGreater(crowd.consensus(comments, SLATE, t)["New York Knicks"][0], 0.6)


class TrackerTest(unittest.TestCase):
    def setUp(self):
        self.t = CrowdTracker(os.path.join(tempfile.mkdtemp(), "c.json"))

    def test_grading_and_record(self):
        self.t.add("a", "Boston Celtics", "New York Knicks", START, 0.64)
        self.t.add("a", "Boston Celtics", "New York Knicks", START, 0.64)  # duplicate ignored
        events = [{"completed": True, "commence_time": "2026-10-31T23:00:00Z",
                   "scores": [{"name": "Boston Celtics", "score": "112"}, {"name": "New York Knicks", "score": "104"}]}]
        self.t.grade(crowd.results_from_scores(events))
        self.assertEqual(self.t.record("a"), (1, 1, 0.64))

    def test_unknown_poster_is_neutral_and_skill_is_bounded(self):
        self.assertEqual(self.t.skill("nobody"), 1.0)
        for i in range(200):
            self.t.data["picks"].append({"author": "loser", "team": "X", "opponent": "Y",
                                         "start": "2026-01-01", "fair_prob": 0.6, "won": False})
        self.assertEqual(self.t.skill("loser"), 0.25)

    def fill(self, wins, n, fair=0.5):
        self.t.data["picks"] = [{"author": f"u{i}", "team": "X", "opponent": "Y", "start": "2026-01-01",
                                 "fair_prob": fair, "won": i < wins} for i in range(n)]

    def test_auto_follows_until_enough_data(self):
        self.fill(5, 20)
        self.assertEqual(self.t.direction("auto"), 1)

    def test_auto_fades_a_crowd_that_loses(self):
        self.fill(40, 100)  # won 40, odds expected 50
        self.assertEqual(self.t.direction("auto"), -1)

    def test_auto_follows_a_crowd_that_wins(self):
        self.fill(58, 100)
        self.assertEqual(self.t.direction("auto"), 1)

    def test_fixed_modes(self):
        self.assertEqual((self.t.direction("follow"), self.t.direction("fade"), self.t.direction("off")), (1, -1, 0))

    def test_saves_and_reloads(self):
        self.t.add("a", "Boston Celtics", "New York Knicks", START, 0.64)
        self.t.save()
        self.assertEqual(len(CrowdTracker(self.t.path).data["picks"]), 1)


class RedditParsingTest(unittest.TestCase):
    def test_walks_nested_comments_and_skips_bots(self):
        client = crowd.RedditClient("id", "secret")
        thread = [{}, {"data": {"children": [
            {"kind": "t1", "data": {"author": "a", "body": "Celtics ML", "score": 5, "replies": {"data": {"children": [
                {"kind": "t1", "data": {"author": "b", "body": "Lakers -3", "score": 2, "replies": ""}}]}}}},
            {"kind": "t1", "data": {"author": "AutoModerator", "body": "rules", "score": 1}},
            {"kind": "more", "data": {}},
        ]}}]
        client._get = lambda path, params=None: thread
        self.assertEqual([c.author for c in client.comments("x")], ["a", "b"])

    def test_finds_todays_nba_threads(self):
        client = crowd.RedditClient("id", "secret")
        now = START
        recent = now.timestamp() - 3600
        client._get = lambda path, params=None: {"data": {"children": [
            {"data": {"id": "1", "title": "NBA Betting Picks - Friday 10/31", "created_utc": recent}},
            {"data": {"id": "2", "title": "NFL Picks", "created_utc": recent}},
            {"data": {"id": "3", "title": "Daily NBA thread", "created_utc": recent - 5 * 86400}},
        ]}}
        self.assertEqual(list(client.todays_threads("sportsbook", now)), ["1"])


if __name__ == "__main__":
    unittest.main()
