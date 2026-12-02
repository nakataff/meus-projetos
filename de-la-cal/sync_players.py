"""Enriquece jogadores do Brasileirão 2026 sem inventar estatísticas.

Lê a lista histórica de artilheiros salva localmente e tenta obter identidade,
imagem, posição e números da edição de 2026 na ESPN.
Um campo ausente continua ausente; não substituímos por zero.
"""
from __future__ import annotations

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

ROOT = Path(__file__).resolve().parent
CLUBS = ROOT / "clubes-2026.json"
OUTPUT = ROOT / "player-stats-2026.json"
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

    fields = {
        "games": ("appearances", "gamesPlayed", "gamesAppeared", "totalAppearances"),
        "starts": ("starts", "gamesStarted", "startingXI"),
        "minutes": ("minutes", "minutesPlayed", "totalMinutes"),
        "goals": ("totalGoals", "goals"),
        "assists": ("goalAssists", "assists"),
        "shots": ("totalShots", "shots"),
        "shotsOnTarget": ("shotsOnTarget",),
        "yellowCards": ("yellowCards",),
        "redCards": ("redCards",),
        "saves": ("saves", "totalSaves"),
        "cleanSheets": ("cleanSheets",),
        "foulsCommitted": ("foulsCommitted",),
        "foulsSuffered": ("foulsSuffered",),
        "offsides": ("offsides",),
        "tackles": ("tackles", "totalTackles"),
        "interceptions": ("interceptions",),
        "totalPasses": ("totalPasses", "passes"),
        "accuratePasses": ("accuratePasses", "passesCompleted"),
        "clearances": ("clearances",),
    }
    parsed = {}
    for label, possibilities in fields.items():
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


def fetch_player(name, athlete, prior: dict):
    info = {"name": name, "espnId": str(athlete["id"])}
    position = athlete.get("position") or {}
    if isinstance(position, dict):
        if position.get("displayName"):
            info["position"] = position["displayName"]
    if athlete.get("jersey"):
        info["number"] = str(athlete["jersey"])
    if athlete.get("age"):
        info["age"] = athlete["age"]
    if athlete.get("citizenship"):
        info["nationality"] = athlete["citizenship"]
    if (athlete.get("headshot") or {}).get("href"):
        info["photo"] = athlete["headshot"]["href"]

    url = f"{CORE}/seasons/2026/types/1/athletes/{athlete['id']}/statistics"
    try:
        detail = parse_stats(request_json(url, attempts=1))
        info.update(detail)
    except (HTTPError, URLError, TimeoutError, ValueError, OSError) as exc:
        LOGGER.debug("Sem detalhes da ESPN para %s: %s", name, exc)
        # Conserva campos validados no cache anterior, se o endpoint falhar.
        for field in (
            "games", "starts", "minutes", "goals", "assists", "shots",
            "shotsOnTarget", "yellowCards", "redCards", "saves",
            "cleanSheets", "foulsCommitted", "foulsSuffered", "offsides",
            "tackles", "interceptions", "totalPasses", "accuratePasses",
            "clearances",
        ):
            if number(prior.get(field)) is not None:
                info[field] = prior[field]
    return info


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
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures = [
                pool.submit(fetch_player, name, athlete, previous)
                for name, athlete, previous in matched
            ]
            for f in as_completed(futures):
                records.append(f.result())
        # Não confunde elenco atual com participação no Brasileirão 2026.
        records = [
            p for p in records
            if canonical(p["name"]) in base_names or (number(p.get("games")) or 0) > 0
        ]
        known = {canonical(p["name"]) for p in records}
        for p in before.values():
            if canonical(p["name"]) not in known:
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
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    LOGGER.info(
        "Atualizado: %s clubes, %s jogadores, %s fichas com métricas ESPN",
        found_teams, eligible, with_metrics
    )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    update()
