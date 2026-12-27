"""Clubes e jogadores das outras ligas do DE LA CAL, e números de clube do Brasileirão.

A lista de clubes da ESPN não aceita consulta direta do navegador, então o site lê
os arquivos de `ligas/`, gerados aqui uma vez por dia. Campo ausente continua ausente.
"""
from __future__ import annotations

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
import json
import logging
import sys

from sync_players import (CLUBS, TEAM, XA, XG, fetch_bio, fetch_stats, flatten_roster, lined_up,
                          locate_team, number, parse_stats, played_for, request_json, role, shared_ids, update_games)

ROOT = Path(__file__).resolve().parent / "ligas"
SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
CORE = "https://sports.core.api.espn.com/v2/sports/soccer/leagues"
LOGGER = logging.getLogger("dlc.world")
FAILURES = (HTTPError, URLError, TimeoutError, ValueError, OSError, RuntimeError, KeyError)
BRT = timezone(timedelta(hours=-3))
EUROPE = [f"2026{m:02d}" for m in range(7, 13)] + [f"2027{m:02d}" for m in range(1, 7)]
BRAZIL = [f"2026{m:02d}" for m in range(1, 13)]
CUPS = {"conmebol.libertadores", "uefa.champions"}
LEAGUES = {"bra.2": BRAZIL, "conmebol.libertadores": BRAZIL, "uefa.champions": EUROPE,
           "eng.1": EUROPE, "esp.1": EUROPE, "ita.1": EUROPE}

# Campo salvo -> nome na ESPN, para os totais do clube na temporada.
CLUB_FIELDS = {
    "games": "appearances", "goals": "totalGoals", "conceded": "goalsConceded",
    "shots": "totalShots", "shotsOnTarget": "shotsOnTarget", "xgPerGame": "avgExpectedGoals",
    "xgAgainstPerGame": "avgExpectedGoalsConceded", "bigChances": "bigChanceCreated",
    "corners": "wonCorners", "headedGoals": "headedGoals", "woodwork": "shotsOnPost",
    "possession": "possessionPct", "passes": "totalPasses", "accuratePasses": "accuratePasses",
    "accurateCrosses": "accurateCrosses", "accurateLongBalls": "accurateLongBalls", "keyPasses": "shotAssists",
    "tackles": "totalTackles", "interceptions": "interceptions", "recoveries": "recoveries",
    "clearances": "totalClearance", "duelsWon": "duelsWon", "duelsLost": "duelsLost",
    "saves": "saves", "fouls": "foulsCommitted", "foulsSuffered": "foulsSuffered",
    "yellowCards": "yellowCards", "redCards": "redCards", "offsides": "offsides",
}


def plain(value):
    """1.0 vira 1; frações ficam com três casas."""
    return int(value) if float(value).is_integer() else round(value, 3)


def club_stats(payload: dict) -> dict:
    found = {s.get("name"): number(s.get("value")) for c in (payload.get("splits") or {}).get("categories") or []
             for s in c.get("stats") or []}
    return {key: plain(found[name]) for key, name in CLUB_FIELDS.items() if found.get(name) is not None
            and (found[name] or key not in ("xgPerGame", "xgAgainstPerGame"))}


def read_standings(payload: dict) -> dict:
    """Posição e campanha por código de clube; em copas, dentro do grupo."""
    rows = {}
    groups = payload.get("children") or [payload]
    for group in groups:
        entries = (group.get("standings") or {}).get("entries") or []
        for entry in entries:
            stats = {s["name"]: s.get("value") for s in entry.get("stats") or []}
            row = {key: plain(stats[name]) for key, name in
                   {"position": "rank", "points": "points", "games": "gamesPlayed"}.items() if stats.get(name) is not None}
            if len(groups) > 1:
                row["group"] = str(group.get("name") or "").replace("Group", "Grupo")
            rows[str(entry["team"]["id"])] = row
    return rows


def read_matches(events: list, cup: bool) -> list:
    """Jogos encerrados em ordem: [número, casa, fora, gols, gols, data, código]."""
    done = {}
    phases = Counter((e.get("season") or {}).get("slug") for e in events)
    regular = phases.most_common(1)[0][0] if phases else None
    for event in events:
        # Mata-mata de acesso não conta na campanha do campeonato.
        if not cup and (event.get("season") or {}).get("slug") != regular:
            continue
        game = event["competitions"][0]
        if not ((game.get("status") or event["status"])["type"]).get("completed"):
            continue
        sides = {c["homeAway"]: c for c in game["competitors"]}
        try:
            score = [int(sides[k]["score"]) for k in ("home", "away")]
        except (KeyError, TypeError, ValueError):
            continue
        when = datetime.fromisoformat(event["date"].replace("Z", "+00:00"))
        done[str(event["id"])] = (when, [str(sides[k]["team"]["id"]) for k in ("home", "away")], score)
    ordered = sorted(done.items(), key=lambda item: (item[1][0], item[0]))
    return [[i, *teams, *score, when.astimezone(BRT).strftime("%d/%m/%Y %H:%M"), event]
            for i, (event, (when, teams, score)) in enumerate(ordered, 1)]


def appearances(athlete: dict) -> float:
    cats = ((athlete.get("statistics") or {}).get("splits") or {}).get("categories") or []
    return next((s.get("value") or 0 for c in cats for s in c.get("stats") or [] if s.get("name") == "appearances"), 0)


def describe(athlete: dict) -> dict:
    info = {"name": athlete["displayName"], "espnId": str(athlete["id"])}
    place = (athlete.get("position") or {}).get("displayName")
    if place and place != "Unknown":
        info["position"] = place
    for key, field in (("number", "jersey"), ("age", "age"), ("nationality", "citizenship")):
        if athlete.get(field):
            info[key] = athlete[field]
    if athlete.get("dateOfBirth"):
        info["born"] = athlete["dateOfBirth"][:10]
    if (athlete.get("headshot") or {}).get("href"):
        info["photo"] = athlete["headshot"]["href"]
    return info


def soft(url: str) -> dict:
    try:
        return request_json(url)
    except FAILURES as exc:
        LOGGER.debug("Sem resposta de %s: %s", url, exc)
        return {}


def from_games(rows: list) -> dict:
    """Totais básicos somados das escalações, jogo a jogo."""
    total = {"games": len(rows), "starts": sum(row[2] for row in rows)}
    if all(row[3] is not None for row in rows):
        total["minutes"] = sum(row[3] for row in rows)
    names = ("goals", "assists", "shots", "shotsOnTarget", "foulsCommitted", "foulsSuffered",
             "yellowCards", "redCards", "saves")
    for column, name in enumerate(names, 4):
        values = [row[column] for row in rows if row[column] is not None]
        if values:
            total[name] = sum(values)
    return total


def fetch_athlete(code: str, athlete: dict, team: str, games: dict, shared: set, with_xg: bool) -> dict:
    """Ficha completa: identidade, números da temporada e xG somado dos jogos."""
    pid = str(athlete["id"])
    split = pid in shared
    rows = [row for row in games["players"].get(pid, []) if not split or row[TEAM] == team]
    info = {"name": athlete["displayName"], "espnId": pid, "shared": True} if split else describe(athlete)
    try:
        stats = fetch_stats(pid, [team] if split else played_for(games, pid), split, f"{CORE}/{code}")
    except FAILURES:
        stats = {}
    # A ESPN deixa fases preliminares e jogos do dia fora do total: vale a soma dos jogos.
    if len(rows) > (stats.get("games") or 0):
        stats.update(from_games(rows))
    if (split or "position" not in info) and lined_up(rows):
        info["position"] = lined_up(rows)
    place = role(info.get("position"), rows)
    if place:
        info["role"] = place
    for field, column in (("xg", XG), ("xa", XA)):
        values = [row[column] for row in rows if row[column] is not None]
        if with_xg and values:
            stats[field] = round(sum(values), 2)
    clubs = len(set(row[TEAM] for row in rows))
    return {**info, **({"clubs": clubs} if clubs > 1 else {}), **{k: plain(v) for k, v in stats.items()}}


def catalogue(code: str) -> list[dict]:
    payload = request_json(f"{SITE}/{code}/teams?limit=200")
    rows = ((payload.get("sports") or [{}])[0].get("leagues") or [{}])[0].get("teams") or []
    return [row["team"] for row in rows if isinstance(row.get("team"), dict)]


def sync_league(code: str, pool: ThreadPoolExecutor) -> dict:
    teams = {str(t["id"]): t for t in catalogue(code)}
    if len(teams) < 15:
        raise ValueError(f"lista com {len(teams)} clubes")
    base = f"{SITE}/{code}"
    table = pool.submit(soft, f"https://site.api.espn.com/apis/v2/sports/soccer/{code}/standings?season=2026")
    pages = pool.map(lambda m: soft(f"{base}/scoreboard?limit=300&dates={m}"), LEAGUES[code])
    events = {e["id"]: e for page in pages for e in page.get("events") or []}
    rows = read_matches(list(events.values()), code in CUPS)
    if not rows:
        raise ValueError("nenhum jogo encerrado")
    # A lista da ESPN esquece clubes que caíram nas fases preliminares.
    played = {team for row in rows for team in row[1:3]}
    for event in events.values():
        for side in event["competitions"][0]["competitors"]:
            info = side["team"]
            if str(info["id"]) in played and str(info["id"]) not in teams:
                teams[str(info["id"])] = {**info, "logos": [{"href": info.get("logo")}]}
    rosters = pool.map(lambda t: soft(f"{base}/teams/{t}/roster?season=2026"), teams)
    totals = pool.map(lambda t: soft(f"{CORE}/{code}/seasons/2026/types/1/teams/{t}/statistics"), teams)

    games = update_games(ROOT / f"jogos-{code}.json", [row[6] for row in rows], base)
    shared = shared_ids(games)
    # xG só vale se a narração com a posição dos chutes cobre quase todos os jogos.
    covered = {row[0] for lines in games["players"].values() for row in lines if row[XG] is not None}
    with_xg = len(covered) >= 0.95 * len(rows)

    squad = {team: [a for a in flatten_roster(roster) if appearances(a) > 0 or str(a["id"]) in games["players"]]
             for team, roster in zip(teams, rosters)}
    if sum(map(len, squad.values())) < 150:
        raise ValueError("elencos vazios")
    # Quem atuou e saiu do elenco entra pelo último clube que defendeu na liga.
    listed = {str(a["id"]) for athletes in squad.values() for a in athletes}
    gone = [(pid, name, team) for pid, (name, team) in games["names"].items() if pid not in listed and team in squad]
    for (_, _, team), bio in zip(gone, pool.map(lambda g: fetch_bio(g[0], g[1], f"{CORE}/{code}"), gone)):
        squad[team].append(bio)
    for pid in shared:
        for team in played_for(games, pid):
            if team in squad and all(str(a["id"]) != pid for a in squad[team]):
                squad[team].append({"id": pid, "displayName": games["names"][pid][0]})
    flat = [(team, a) for team, athletes in squad.items() for a in athletes]
    sheets = list(pool.map(lambda row: fetch_athlete(code, row[1], row[0], games, shared, with_xg), flat))

    standing = read_standings(table.result())
    known = {team: info["displayName"] for team, info in teams.items()}
    matches = [[row[0], known[row[1]], known[row[2]], *row[3:]]
               for row in rows]
    clubs = []
    for (team, info), payload in zip(teams.items(), totals):
        logo = (info.get("logos") or [{}])[0].get("href")
        clubs.append({"id": team, "name": info["displayName"], **({"logo": logo} if logo else {}),
                      **standing.get(team, {}), "stats": club_stats(payload)})
    players = {known[team]: {"espnTeamId": team, "players": []} for team in teams}
    for (team, _), sheet in zip(flat, sheets):
        players[known[team]]["players"].append(sheet)
    return {"clubs": clubs, "matches": matches, "teams": players}


def sync_brazil(pool: ThreadPoolExecutor) -> dict:
    """Série A: só os totais dos clubes; o resto já vem de sync.py e sync_players.py."""
    catalog = catalogue("bra.1")
    pairs = [(name, locate_team(catalog, name)) for name in json.loads(CLUBS.read_text(encoding="utf-8"))]
    pairs = [(name, str(team["id"])) for name, team in pairs if team]
    totals = pool.map(lambda p: soft(f"{CORE}/bra.1/seasons/2026/types/1/teams/{p[1]}/statistics"), pairs)
    clubs = [{"id": team, "name": name, "stats": club_stats(payload)} for (name, team), payload in zip(pairs, totals)]
    if sum(bool(c["stats"]) for c in clubs) < 15:
        raise ValueError("totais dos clubes indisponíveis")
    return {"clubs": clubs}


def main(codes: list[str]) -> int:
    ROOT.mkdir(exist_ok=True)
    failed = 0
    with ThreadPoolExecutor(max_workers=10) as pool:
        for code in codes or ["bra.1", *LEAGUES]:
            try:
                data = sync_brazil(pool) if code == "bra.1" else sync_league(code, pool)
            except FAILURES as exc:
                # O arquivo anterior continua valendo.
                LOGGER.warning("%s não atualizada: %s", code, exc)
                failed += 1
                continue
            data = {"season": 2026, "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), **data}
            (ROOT / f"{code}.json").write_text(
                json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
            LOGGER.info("%s: %s clubes, %s jogos, %s jogadores", code, len(data["clubs"]), len(data.get("matches", [])),
                        sum(len(t["players"]) for t in data.get("teams", {}).values()))
    return int(failed > len(codes or LEAGUES) / 2)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s: %(message)s")
    sys.exit(main(sys.argv[1:]))
