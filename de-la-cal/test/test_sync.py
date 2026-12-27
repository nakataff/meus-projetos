import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sync
import sync_players


def event(code, date, state, score=("1", "0")):
    return {"id": code, "date": date, "status": {"type": {"name": state, "completed": state == "STATUS_FULL_TIME"}},
            "competitions": [{"competitors": [
                {"homeAway": "home", "team": {"id": "1"}, "score": score[0]},
                {"homeAway": "away", "team": {"id": "2"}, "score": score[1]}]}]}


class SyncTest(unittest.TestCase):
    names = {"1": "Bahia", "2": "Remo"}

    def test_postponed_game_uses_the_played_date(self):
        found = sync.fixtures([event("b", "2026-05-02T00:30Z", "STATUS_FULL_TIME"),
                               event("a", "2026-03-01T19:00Z", "STATUS_POSTPONED")], self.names)
        self.assertEqual(found[("Bahia", "Remo")]["id"], "b")
        self.assertEqual(found[("Bahia", "Remo")]["date"], "01/05/2026 21:30")

    def test_tie_is_broken_by_direct_games(self):
        def entry(team):
            stats = dict(points=3, gamesPlayed=2, wins=1, ties=0, losses=1, pointDifferential=0, pointsFor=2)
            return {"team": {"id": team}, "stats": [{"name": k, "value": v} for k, v in stats.items()]}
        payload = {"children": [{"standings": {"entries": [entry("1"), entry("2")]}}]}
        found = {("Bahia", "Remo"): {"score": [0, 2]}}
        table = sync.standings(payload, self.names, found, {})
        self.assertEqual([row[1] for row in table], ["Remo", "Bahia"])

    def test_minutes_from_substitutions(self):
        def athlete(pid, **extra):
            return {"athlete": {"id": pid, "displayName": pid}, "position": {"abbreviation": "F"}, "stats": [], **extra}
        summary = {
            "keyEvents": [{"type": {"type": "substitution"}, "clock": {"displayValue": "60'"},
                           "participants": [{"athlete": {"id": "in"}}, {"athlete": {"id": "out"}}]}],
            "rosters": [{"homeAway": "home", "team": {"id": "1"}, "roster": [
                athlete("full", starter=True), athlete("out", starter=True, subbedOut=True),
                athlete("in", starter=False, subbedIn=True), athlete("bench", starter=False)]}]}
        minutes = {pid: line[2] for pid, _, _, line in sync_players.read_lineups(summary)}
        self.assertEqual(minutes, {"full": 90, "out": 60, "in": 30})


if __name__ == "__main__":
    unittest.main()
