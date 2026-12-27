import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sync
import sync_photos
import sync_players
import sync_world
import xg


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

    def test_xg_matches_the_shared_cases(self):
        cases = json.loads((Path(__file__).parent / "xg-cases.json").read_text())
        for case in cases:
            self.assertEqual(xg.shot_xg(case["play"]) is None, case["xg"] is None)
            if case["xg"] is not None:
                self.assertAlmostEqual(xg.shot_xg(case["play"]), case["xg"])

    def test_same_code_in_both_teams_is_two_people(self):
        def row(game, team):
            return [game, *[0] * (sync_players.TEAM - 1), team, None, None]
        games = {"players": {"1": [row("x", "10"), row("x", "20")], "2": [row("x", "10"), row("y", "20")]}}
        self.assertEqual(sync_players.shared_ids(games), {"1"})

    def test_playoff_is_out_of_the_league_but_in_the_cup(self):
        games = [event(c, f"2026-05-0{i}T20:00Z", "STATUS_FULL_TIME") for i, c in enumerate("abc", 1)]
        for game, slug in zip(games, ("regular", "regular", "playoff")):
            game["season"] = {"slug": slug}
        self.assertEqual([r[6] if len(r) > 6 else r[-1] for r in sync_world.read_matches(games, False)], ["a", "b"])
        self.assertEqual(len(sync_world.read_matches(games, True)), 3)

    def test_photo_queue_alternates_leagues_by_goals(self):
        def league(folder, name, *goals):
            path = Path(folder) / name
            people = [{"espnId": f"{name}{g}", "name": "x", "games": 1, "goals": g} for g in goals]
            path.write_text(json.dumps({"teams": {"A": {"players": people}}}))
            return path
        with tempfile.TemporaryDirectory() as folder:
            queue = sync_photos.by_importance([league(folder, "a", 1, 9), league(folder, "b", 5, 3)])
        self.assertEqual(list(queue), ["a9", "b5", "a1", "b3"])

    def test_photo_needs_the_same_person(self):
        player = {"name": "Riquelme", "born": "2006-08-20"}
        found = {"strSport": "Soccer", "strPlayer": "Rodrigo Riquelme", "strTeam": "Palmeiras", "dateBorn": "2000-04-02"}
        self.assertFalse(sync_photos.accept(player, "Palmeiras", found))
        self.assertTrue(sync_photos.accept(player, "Palmeiras", {**found, "dateBorn": "2006-08-21"}))
        self.assertFalse(sync_photos.accept({"name": "Riquelme"}, "Palmeiras", found))
        wrong_date = {"strSport": "Soccer", "strPlayer": "Matheus Pereira", "strTeam": "Cruzeiro", "dateBorn": "1996-05-05"}
        self.assertTrue(sync_photos.accept({"name": "Matheus Pereira", "born": "1998-02-25"}, "Cruzeiro", wrong_date))
        self.assertFalse(sync_photos.accept({"name": "Matheus Pereira", "born": "1998-02-25"}, "Santos", wrong_date))


if __name__ == "__main__":
    unittest.main()
