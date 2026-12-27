"""Enriquece jogadores do Brasileirão 2026 sem inventar estatísticas.

Lê a lista histórica de artilheiros salva localmente e tenta obter identidade,
imagem, posição e números da edição de 2026 na ESPN. As escalações de cada jogo
encerrado completam quem já deixou o clube e geram o histórico jogo a jogo.
Um campo ausente continua ausente; não substituímos por zero.
"""
from __future__ import annotations

from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import json
import logging
import re
import time
import unicodedata

from xg import shot_xg

ROOT = Path(__file__).resolve().parent
CLUBS = ROOT / "clubes-2026.json"
OUTPUT = ROOT / "player-stats-2026.json"
GAMES = ROOT / "player-games-2026.json"
EDITION = ROOT / "brasileirao.json"
SPORT = "https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1"
CORE = "https://sports.core.api.espn.com/v2/sports/soccer/leagues/bra.1"
LOGGER = logging.getLogger("dlc.players")
ALIASES = {
    "jorge-carrascal": "carrascal",
    "giorgian-de-arrascaeta": "arrascaeta",
    "giorgian-arrascaeta": "arrascaeta",
    "everton-cebolinha": "everton",
    "gonzalo-plata": "plata",
    "pedro-guilherme": "pedro",
    "gabriel-barbosa": "gabriel",
    "gabriel-gabigol": "gabriel",
    "jose-pedro": "pedro",
}
TEAM_ALIASES = {
    "athletico-pr": ["athletico-pr", "athletico-paranaense"],
    "atletico-mg": ["atletico-mg", "atletico-mineiro", "atletico-mg"],
    "bragantino": ["bragantino", "red-bull-bragantino"],
    "vasco": ["vasco", "vasco-da-gama"],
    "sao-paulo": ["sao-paulo", "sao-paulo-fc"],
    "vitoria": ["vitoria", "ec-vitoria"],
}


# Campo salvo -> nomes na ESPN. Só entram métricas do próprio atleta: a ESPN também
# devolve somas do time em campo (attemptsInBox, attemptsOutBox, goalDifference).
FIELDS = {
    "games": ("appearances", "gamesPlayed", "gamesAppeared", "totalAppearances"),
    "starts": ("starts", "gamesStarted", "startingXI"),
    "minutes": ("minutes", "minutesPlayed", "totalMinutes"),
    "goals": ("totalGoals", "goals"),
    "assists": ("goalAssists", "assists"),
    "shots": ("totalShots", "shots"),
    "shotsOnTarget": ("shotsOnTarget",),
    "headedGoals": ("headedGoals",),
    "penaltyGoals": ("penaltyKickGoals",),
    "penaltyShots": ("penaltyKickShots",),
    "woodwork": ("shotsOnPost",),
    "bigChancesCreated": ("bigChanceCreated",),
    "bigChancesMissed": ("bigChanceMissed",),
    "keyPasses": ("shotAssists",),
    "touches": ("touches",),
    "touchesInBox": ("touchesInOppBox",),
    "progressiveCarries": ("progressiveCarries",),
    "totalPasses": ("totalPasses", "passes"),
    "accuratePasses": ("accuratePasses", "passesCompleted"),
    "crosses": ("totalCrosses",),
    "accurateCrosses": ("accurateCrosses",),
    "longBalls": ("totalLongBalls",),
    "accurateLongBalls": ("accurateLongBalls",),
    "tackles": ("tackles", "totalTackles"),
    "tacklesWon": ("effectiveTackles",),
    "interceptions": ("interceptions",),
    "clearances": ("clearances", "totalClearance"),
    "blockedShots": ("blockedShots",),
    "recoveries": ("recoveries",),
    "duelsWon": ("duelsWon",),
    "duelsLost": ("duelsLost",),
    "foulsCommitted": ("foulsCommitted",),
    "foulsSuffered": ("foulsSuffered",),
    "offsides": ("offsides",),
    "yellowCards": ("yellowCards",),
    "redCards": ("redCards",),
    "saves": ("saves", "totalSaves"),
    "goalsConceded": ("goalsConceded",),
    "cleanSheets": ("cleanSheets", "cleanSheet"),
    "penaltiesSaved": ("penaltyKicksSaved",),
    "bigChanceSaves": ("bigChanceSaves",),
    "crossesCaught": ("crossesCaught",),
    "punches": ("punches",),
}
GAME_STATS = ("totalGoals", "goalAssists", "totalShots", "shotsOnTarget",
              "foulsCommitted", "foulsSuffered", "yellowCards", "redCards", "saves")


POSITION, TEAM, XG, XA = range(4 + len(GAME_STATS), 8 + len(GAME_STATS))


def slug(value: str) -> str:
    value = unicodedata.normalize("NFD", str(value or ""))
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    return re.sub(r"(^-|-$)", "", re.sub(r"[^a-z0-9]+", "-", value.lower()))


def canonical(value: str) -> str:
    text = slug(value)
    return ALIASES.get(text, text)


def request_json(url: str, attempts: int = 2) -> dict:
    for i in range(attempts):
        try:
            request = Request(
                url,
                headers={
                    "User-Agent": "DeLaCal/1.0 (read-only football statistics)",
                    "Accept": "application/json",
                },
            )
            with urlopen(request, timeout=11) as response:
                result = json.load(response)
            if not isinstance(result, dict):
                raise ValueError("Resposta não é objeto JSON")
            return result
        except (HTTPError, URLError, TimeoutError, ValueError, OSError) as exc:
            if i + 1 == attempts or isinstance(exc, HTTPError) and exc.code in (400, 401, 403, 404):
                raise
            time.sleep(0.6 * (i + 1))
    raise RuntimeError("Erro sem resposta")


def number(raw):
    if isinstance(raw, bool) or raw is None:
        return None
    if isinstance(raw, (int, float)):
        return raw
    if isinstance(raw, str) and re.fullmatch(r"\s*\d+(?:\.\d+)?\s*", raw):
        return float(raw) if "." in raw else int(raw)
    return None


def parse_stats(payload: dict) -> dict:
    """Conservador: lê apenas métricas identificadas e numéricas."""
    splits = payload.get("splits") or {}
    if isinstance(splits, list):
        categories = [
            cat
            for split in splits if isinstance(split, dict)
            for cat in (split.get("categories") or [])
        ]
    else:
        categories = splits.get("categories") or payload.get("categories") or []
    values = {}
    for category in categories:
        if not isinstance(category, dict):
            continue
        for stat in category.get("stats") or []:
            if not isinstance(stat, dict):
                continue
            name = slug(stat.get("name") or stat.get("abbreviation") or stat.get("displayName"))
            val = number(stat.get("value"))
            if val is None:
                val = number(stat.get("displayValue"))
            if name and val is not None and name not in values:
                values[name] = val

    parsed = {}
    for label, possibilities in FIELDS.items():
        for alias in possibilities:
            if slug(alias) in values:
                parsed[label] = values[slug(alias)]
                break
    return parsed


def locate_team(teams: list[dict], name: str):
    candidates = TEAM_ALIASES.get(slug(name), [slug(name)])
    for item in teams:
        forms = [
            slug(item.get("displayName")), slug(item.get("shortDisplayName")),
            slug(item.get("name")),
        ]
        if any(candidate == form or candidate in form.split("-") or
               form.endswith("-" + candidate) or
               form.startswith(candidate + "-")
               for form in forms for candidate in candidates):
            return item
    return None


def flatten_roster(payload: dict):
    athletes = payload.get("athletes") or []
    all_players = []
    for group in athletes:
        if not isinstance(group, dict):
            continue
        individuals = group.get("items") if isinstance(group.get("items"), list) else [group]
        for player in individuals:
            if isinstance(player, dict) and player.get("displayName") and player.get("id"):
                all_players.append(player)
    return all_players


def find_athlete(athletes: list[dict], name: str):
    target = canonical(name)
    for athlete in athletes:
        names = (athlete.get("displayName"), athlete.get("shortName"), athlete.get("fullName"))
        if any(canonical(candidate) == target for candidate in names if candidate):
            return athlete
    return None


def fetch_stats(pid: str, teams: list[str], shared: bool = False, core: str = CORE) -> dict:
    """Soma as passagens por clubes da liga: a ficha geral traz só a última."""
    if len(teams) < 2 and not shared:
        return parse_stats(request_json(f"{core}/seasons/2026/types/1/athletes/{pid}/statistics", attempts=1))
    total = {}
    for team in teams:
        url = f"{core}/seasons/2026/types/1/teams/{team}/athletes/{pid}/statistics"
        for field, value in parse_stats(request_json(url)).items():
            total[field] = total.get(field, 0) + value
    return total


def fetch_player(name, athlete, prior: dict, teams: list[str], shared: bool = False):
    info = {"name": name, "espnId": str(athlete["id"])}
    if shared:
        # A identidade do cadastro é de um dos dois; sem saber qual, fica vazia.
        info["shared"] = True
        athlete = {"id": athlete["id"]}
    position = athlete.get("position") or {}
    if isinstance(position, dict):
        if position.get("displayName") not in (None, "Unknown"):
            info["position"] = position["displayName"]
        elif number(prior.get("saves")):
            info["position"] = "Goalkeeper"
    if athlete.get("jersey"):
        info["number"] = str(athlete["jersey"])
    if athlete.get("age"):
        info["age"] = athlete["age"]
    if athlete.get("dateOfBirth"):
        info["born"] = athlete["dateOfBirth"][:10]
    if athlete.get("citizenship"):
        info["nationality"] = athlete["citizenship"]
    if (athlete.get("headshot") or {}).get("href"):
        info["photo"] = athlete["headshot"]["href"]

    if len(teams) > 1:
        info["clubs"] = len(teams)
    try:
        info.update(fetch_stats(info["espnId"], teams, shared))
    except (HTTPError, URLError, TimeoutError, ValueError, OSError) as exc:
        LOGGER.debug("Sem detalhes da ESPN para %s: %s", name, exc)
        # 404 é definitivo: a ESPN não tem números desse cadastro (às vezes um
        # segundo código do mesmo atleta). Herdar pelo nome duplicaria a ficha.
        if isinstance(exc, HTTPError) and exc.code == 404 or prior.get("espnId") != info["espnId"]:
            return info
        # Conserva campos validados no cache anterior, se o endpoint falhar.
        for field in FIELDS:
            if number(prior.get(field)) is not None:
                info[field] = prior[field]
    return info


def clock_minute(play) -> int:
    """Minuto do lance, sem os acréscimos ("45'+2'" conta como 45)."""
    found = re.match(r"\d+", str((play.get("clock") or {}).get("displayValue") or ""))
    return int(found.group()) if found else 0


def expected_goals(summary: dict) -> dict:
    """Soma xG e xA de cada atleta no jogo, por (clube, nome) da narração."""
    totals = {}
    for item in summary.get("commentary") or []:
        play = item.get("play") or {}
        value = shot_xg(play)
        people = [p["athlete"]["displayName"] for p in play.get("participants") or [] if p.get("athlete")]
        if value is None or not people:
            continue
        team = (play.get("team") or {}).get("displayName")
        totals.setdefault((team, people[0]), [0, 0])[0] += value
        # Em pênalti defendido, o segundo nome não é de quem deu o passe.
        if len(people) > 1 and not play["type"]["type"].startswith("penalty"):
            totals.setdefault((team, people[1]), [0, 0])[1] += value
    return totals


def read_lineups(summary: dict):
    """Participação de cada atleta em um jogo: (id, nome, clube ESPN, linha)."""
    left, entered = {}, {}
    for play in summary.get("keyEvents") or []:
        ids = [str(p["athlete"]["id"]) for p in play.get("participants") or [] if p.get("athlete")]
        kind = (play.get("type") or {}).get("type")
        if kind == "substitution" and len(ids) == 2:
            entered[ids[0]] = left[ids[1]] = clock_minute(play)
        elif kind == "red-card" and ids:
            left[ids[0]] = clock_minute(play)
    chances = expected_goals(summary)
    rows = []
    for side in summary.get("rosters") or []:
        for item in side.get("roster") or []:
            starter = bool(item.get("starter"))
            if not starter and not item.get("subbedIn"):
                continue
            pid = str(item["athlete"]["id"])
            stats = {x.get("name"): number(x.get("value")) for x in item.get("stats") or []}
            # Sem o minuto da troca não dá para saber o tempo jogado: fica vazio.
            known = (starter or pid in entered) and (not item.get("subbedOut") or pid in left)
            minutes = max(left.get(pid, 90) - (0 if starter else entered[pid]), 1) if known else None
            xg = chances.get((side["team"].get("displayName"), item["athlete"]["displayName"]), [0, 0])
            if not chances:
                xg = [None, None]
            rows.append((pid, item["athlete"]["displayName"], str(side["team"]["id"]), [
                int(side.get("homeAway") == "home"), int(starter), minutes,
                *(None if stats.get(k) is None else int(stats[k]) for k in GAME_STATS),
                (item.get("position") or {}).get("abbreviation") if starter else None,
                str(side["team"]["id"]),
                *(None if v is None else round(v, 3) for v in xg),
            ]))
    return rows


def update_games(path: Path = GAMES, finished: list[str] | None = None, site: str = SPORT) -> dict:
    """Lê somente os jogos encerrados (em ordem de data) que ainda não estão no arquivo."""
    columns = ["event", "home", "starter", "minutes", *GAME_STATS, "position", "team", "xg", "xa"]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        data = {}
    if data.get("columns") != columns:
        # Coluna nova: relê a temporada para todos os jogos terem o mesmo formato.
        data = {"season": 2026, "columns": columns, "events": [], "names": {}, "players": {}}
    known = set(data["events"])
    if finished is None:
        matches = json.loads(EDITION.read_text(encoding="utf-8"))["matches"]
        finished = [m[6] for m in sorted((m for m in matches if len(m) > 6 and m[3] is not None),
                                         key=lambda m: (m[5][6:10], m[5][3:5], m[5][:2], m[5][11:]))]
    todo = [event for event in finished if event not in known]

    def load(event):
        try:
            return event, request_json(f"{site}/summary?event={event}")
        except (HTTPError, URLError, TimeoutError, ValueError, OSError) as exc:
            LOGGER.warning("Escalação indisponível para o jogo %s: %s", event, exc)
            return event, None

    with ThreadPoolExecutor(max_workers=6) as pool:
        loaded = list(pool.map(load, todo))
    for event, summary in loaded:
        rows = read_lineups(summary) if summary else []
        if len(rows) < 22:
            continue
        for pid, name, team, line in rows:
            data["names"][pid] = [name, team]
            data["players"].setdefault(pid, []).append([event, *line])
        data["events"].append(event)
    order = {event: i for i, event in enumerate(finished)}
    for rows in data["players"].values():
        rows.sort(key=lambda row: order.get(row[0], 0))
    if loaded:
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return data


def played_for(games: dict, pid) -> list[str]:
    """Clubes (código ESPN) que o atleta defendeu, na ordem dos jogos."""
    return list(dict.fromkeys(row[TEAM] for row in games["players"].get(str(pid), [])))


def shared_ids(games: dict) -> set[str]:
    """Códigos que a ESPN usa para dois atletas: aparecem nos dois times do mesmo jogo."""
    return {pid for pid, rows in games["players"].items() if len({row[0] for row in rows}) < len(rows)}


def lined_up(rows: list) -> str | None:
    """Posição pelo lugar mais comum na escalação, para quem não tem cadastro confiável."""
    used = Counter(row[POSITION] for row in rows if row[POSITION])
    if not used:
        return None
    spot = used.most_common(1)[0][0]
    if spot == "G":
        return "Goalkeeper"
    if spot.startswith("CD") or spot in ("LB", "RB", "SW", "D"):
        return "Defender"
    return "Forward" if spot in ("F", "LF", "RF", "CF", "CF-L", "CF-R", "RCF", "LCF", "S") else "Midfielder"


def role(position: str | None, rows: list) -> str | None:
    """Separa zagueiros de laterais pelo lugar em que foram escalados."""
    if position != "Defender":
        return position
    used = [row[POSITION] or "" for row in rows]
    centre = sum(p.startswith("CD") or p == "SW" for p in used)
    wide = sum(p in ("LB", "RB", "LM", "RM") for p in used)
    if centre == wide:
        return position
    return "Centre-back" if centre > wide else "Full-back"


def fetch_bio(pid: str, name: str, core: str = CORE) -> dict:
    """Identidade de quem jogou o campeonato, mas não está mais no elenco."""
    try:
        bio = request_json(f"{core}/seasons/2026/athletes/{pid}", attempts=1)
    except (HTTPError, URLError, TimeoutError, ValueError, OSError):
        bio = {}
    return {**bio, "id": pid, "displayName": name}


def update():
    base = json.loads(CLUBS.read_text(encoding="utf-8"))
    try:
        prior = json.loads(OUTPUT.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        prior = {"teams": {}}

    response = request_json(f"{SPORT}/teams?limit=100")
    league = (response.get("sports") or [{}])[0]
    league = (league.get("leagues") or [{}])[0]
    catalog = [t.get("team") for t in league.get("teams") or [] if isinstance(t.get("team"), dict)]
    if len(catalog) < 15:
        raise ValueError(f"Catálogo ESPN incompleto: {len(catalog)} equipes")

    games = update_games()
    rosters = {}
    updated = {}
    found_teams = 0
    eligible = 0
    with_metrics = 0
    for club_name, club in base.items():
        team = locate_team(catalog, club_name)
        if not team:
            LOGGER.warning("Sem identidade ESPN para %s", club_name)
            continue
        try:
            roster = request_json(f"{SPORT}/teams/{team['id']}/roster?season=2026")
        except (HTTPError, URLError, TimeoutError, ValueError, OSError) as exc:
            LOGGER.warning("Elenco indisponível para %s: %s", club_name, exc)
            continue
        athletes = flatten_roster(roster)
        if not athletes:
            LOGGER.warning("Elenco vazio para %s", club_name)
            continue
        found_teams += 1
        rosters[club_name] = (club, team, athletes)

    # Quem atuou e saiu do elenco entra pelo último clube que defendeu na Série A.
    listed = {str(a["id"]) for _, _, athletes in rosters.values() for a in athletes}
    gone = [(pid, name, team) for pid, (name, team) in games["names"].items() if pid not in listed]
    with ThreadPoolExecutor(max_workers=4) as pool:
        bios = list(pool.map(lambda row: fetch_bio(row[0], row[1]), gone))
    for (_, _, team_id), bio in zip(gone, bios):
        for _, team, athletes in rosters.values():
            if str(team["id"]) == team_id:
                athletes.append(bio)

    # Um código para dois atletas vira uma ficha em cada clube, só com os números de lá.
    shared = shared_ids(games)
    for pid in shared:
        for _, team, athletes in rosters.values():
            if str(team["id"]) in played_for(games, pid) and all(str(a["id"]) != pid for a in athletes):
                athletes.append({"id": pid, "displayName": games["names"][pid][0]})

    for club_name, (club, team, athletes) in rosters.items():
        own = str(team["id"])
        before = {
            canonical(p.get("name")): p
            for p in prior.get("teams", {}).get(club_name, {}).get("players", [])
        }
        matched = [
            (p["name"], athlete, before.get(canonical(p["name"]), {}))
            for p in club.get("players", [])
            if (athlete := find_athlete(athletes, p["name"])) is not None
        ]
        # Inclui também goleiros, defensores e jogadores sem gols no arquivo
        # inicial, desde que a ESPN confirme participação em 2026.
        existing_ids = {str(a["id"]) for _, a, _ in matched}
        base_names = {canonical(p["name"]) for p in club.get("players", [])}
        for athlete in athletes:
            if str(athlete["id"]) in existing_ids:
                continue
            name = athlete["displayName"]
            matched.append((name, athlete, before.get(canonical(name), {})))
            existing_ids.add(str(athlete["id"]))
        eligible += len(matched)
        if not matched:
            continue
        records = []
        with ThreadPoolExecutor(max_workers=5) as pool:
            futures = [
                pool.submit(fetch_player, name, athlete, previous,
                            [own] if str(athlete["id"]) in shared else played_for(games, athlete["id"]),
                            str(athlete["id"]) in shared)
                for name, athlete, previous in matched
            ]
            for f in as_completed(futures):
                records.append(f.result())
        for p in records:
            lines = [r for r in games["players"].get(p["espnId"], []) if not p.get("shared") or r[TEAM] == own]
            if p.get("shared") and lined_up(lines):
                p["position"] = lined_up(lines)
            place = role(p.get("position"), lines)
            if place:
                p["role"] = place
            for field, column in (("xg", XG), ("xa", XA)):
                values = [r[column] for r in lines if r[column] is not None]
                if values:
                    p[field] = round(sum(values), 2)
        # Não confunde elenco atual com participação no Brasileirão 2026.
        records = [
            p for p in records
            if canonical(p["name"]) in base_names or (number(p.get("games")) or 0) > 0
        ]
        known = {canonical(p["name"]) for p in records}
        known_ids = {p["espnId"] for p in records} | listed
        for p in before.values():
            if canonical(p["name"]) not in known and p.get("espnId") not in known_ids:
                records.append(p)
                known.add(canonical(p["name"]))
        records.sort(key=lambda p: canonical(p["name"]))
        with_metrics += sum(any(k in p for k in ("games", "assists", "minutes")) for p in records)
        updated[club_name] = {"players": records, "espnTeamId": str(team["id"])}

    # Nunca publica um arquivo vazio se uma fonte externa falhar.
    if found_teams < 10 or eligible < 50:
        raise ValueError(f"Coleta insuficiente: {found_teams} clubes, {eligible} atletas")
    previous_teams = prior.get("teams", {})
    for club, row in previous_teams.items():
        updated.setdefault(club, row)
    output = {
        "season": 2026,
        "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "ESPN Site (elencos) + Core (estatísticas de 2026)",
        "teams": updated,
    }
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    LOGGER.info(
        "Atualizado: %s clubes, %s jogadores, %s fichas com métricas ESPN",
        found_teams, eligible, with_metrics
    )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    update()
