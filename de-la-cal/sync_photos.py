"""Procura fotos gratuitas dos jogadores da Série A 2026 e das outras ligas.

Ordem: TheSportsDB (imagens da comunidade), por nome, e Wikimedia (licença
aberta, com crédito), ligada pelo código ESPN do atleta. A busca grátis devolve
um só atleta, então nomes curtos usam também os nomes completos do Wikidata. Só
aceita foto quando a data de nascimento bate, ou quando nome e clube são iguais.
"""
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urlencode
from urllib.request import Request, urlopen
import json
import sys
import time

from sync_players import slug

HERE = Path(__file__).resolve().parent
STATS = HERE / "player-stats-2026.json"
OUTPUT = HERE / "player-photos-2026.json"
AGENT = "DeLaCal/1.0 (free football statistics site)"
SPORTSDB = "https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p="
PAUSE = 2.1  # O plano grátis aceita 30 buscas por minuto.
RETRY_DAYS = 30
CLUBS = {"Athletico-PR": "athletico-paranaense", "Atlético-MG": "atletico-mineiro",
         "Bragantino": "red-bull-bragantino", "Vasco": "vasco-da-gama"}


def fetch(url, data=None):
    request = Request(url, data=data, headers={"User-Agent": AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=50) as response:
        return json.load(response)


def same_birth(first, second):
    """A ESPN às vezes registra um dia de diferença por causa do fuso."""
    try:
        gap = datetime.fromisoformat(first[:10]) - datetime.fromisoformat(second[:10])
    except (TypeError, ValueError):
        return None
    return abs(gap) <= timedelta(days=1)


def accept(player, club, found):
    if found.get("strSport") != "Soccer":
        return False
    birth = same_birth(player.get("born"), found.get("dateBorn"))
    names = set(slug(player["name"]).split("-")) & set(slug(found.get("strPlayer")).split("-"))
    if birth:
        return bool(names)
    # Datas diferentes: só passa nome composto idêntico no mesmo clube, porque
    # apelidos como "Pedro" ou "Vitinho" se repetem.
    if birth is False and "-" not in slug(player["name"]):
        return False
    team = slug(found.get("strTeam"))
    ours = CLUBS.get(club, slug(club))
    return slug(found.get("strPlayer")) == slug(player["name"]) and (team == ours or team == slug(club))


def wikidata(query):
    return fetch("https://query.wikidata.org/sparql",
                 urlencode({"query": query, "format": "json"}).encode())["results"]["bindings"]


def full_names(players):
    """Outros nomes de cada atleta, do mais longo para o mais curto."""
    values = " ".join(f'"{pid}"' for pid in players)
    rows = wikidata(f"""SELECT DISTINCT ?espn ?name WHERE {{ VALUES ?espn {{ {values} }} ?item wdt:P3681 ?espn.
      {{ ?item rdfs:label ?name }} UNION {{ ?item skos:altLabel ?name }} FILTER(lang(?name) IN ("pt", "pt-br", "en")) }}""")
    names = {}
    for row in rows:
        names.setdefault(row["espn"]["value"], {})[slug(row["name"]["value"])] = row["name"]["value"]
    return {pid: sorted(found.values(), key=lambda n: (len(n.split()) != 2, len(n))) for pid, found in names.items()}


def wikimedia(players):
    """Fotos do Wikidata para todos os códigos ESPN de uma vez."""
    values = " ".join(f'"{pid}"' for pid in players)
    rows = wikidata(f"""SELECT ?espn ?image ?born WHERE {{ VALUES ?espn {{ {values} }}
      ?item wdt:P3681 ?espn; wdt:P18 ?image. OPTIONAL {{ ?item wdt:P569 ?born }} }}""")
    files = {}
    for row in rows:
        pid = row["espn"]["value"]
        if same_birth(players[pid].get("born"), row.get("born", {}).get("value")) is False:
            continue
        files.setdefault(pid, unquote(row["image"]["value"].rsplit("/", 1)[1]).replace("_", " "))
    result, names = {}, list(files.items())
    for start in range(0, len(names), 40):
        part = names[start:start + 40]
        try:
            payload = fetch("https://commons.wikimedia.org/w/api.php?" + urlencode({
                "action": "query", "format": "json", "prop": "imageinfo", "iiprop": "url|extmetadata",
                "iiurlwidth": 330, "titles": "|".join("File:" + f for _, f in part)}))
        except HTTPError as exc:
            print(f"Wikimedia parou no meio: {exc}")
            break
        info = {p["title"][5:]: p["imageinfo"][0] for p in payload["query"]["pages"].values() if p.get("imageinfo")}
        for pid, name in part:
            if name not in info:
                continue
            meta = info[name].get("extmetadata", {})
            result[pid] = {
                "url": info[name]["thumburl"], "source": "Wikimedia", "page": info[name]["descriptionurl"],
                "author": plain(meta.get("Artist", {}).get("value")),
                "license": plain(meta.get("LicenseShortName", {}).get("value")),
            }
    return result


def plain(html):
    import html as entities
    import re
    return " ".join(entities.unescape(re.sub(r"<[^>]+>", " ", html or "")).split())[:120]


def sportsdb(player, club, others=()):
    tried = set()
    for name in [player["name"], *others]:
        if slug(name) in tried or len(tried) >= 4:
            continue
        tried.add(slug(name))
        for item in fetch(SPORTSDB + quote(name)).get("player") or []:
            image = item.get("strCutout") or item.get("strThumb")
            if image and image.startswith("https://") and accept(player, club, item):
                return {"url": image, "source": "TheSportsDB",
                        "page": f"https://www.thesportsdb.com/player/{item['idPlayer']}"}
        time.sleep(PAUSE)
    return None


def optional(source, players):
    """O Wikimedia limita acessos; se recusar, tenta de novo na próxima rodada."""
    if not players:
        return {}
    try:
        return source(players)
    except HTTPError as exc:
        print(f"{source.__name__} indisponível agora: {exc}")
        return {}


def by_importance(paths):
    """Jogadores de todas as ligas, um de cada por vez, começando por quem mais participa de gols."""
    ranked = []
    for path in paths:
        teams = json.loads(path.read_text(encoding="utf-8")).get("teams") or {}
        squad = [(p, club) for club, row in teams.items() for p in row["players"] if p.get("games") and not p.get("shared")]
        squad.sort(key=lambda item: (-(item[0].get("goals") or 0) - (item[0].get("assists") or 0), -(item[0].get("minutes") or 0)))
        ranked += [(place, p, club) for place, (p, club) in enumerate(squad)]
    ranked.sort(key=lambda item: item[0])
    players = {}
    for _, p, club in ranked:
        players.setdefault(p["espnId"], (p, club))
    return players


def main(limit):
    leagues = sorted(p for p in (HERE / "ligas").glob("*.json") if not p.name.startswith("jogos-"))
    players = by_importance([STATS, *leagues])
    try:
        data = json.loads(OUTPUT.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        data = {"photos": {}, "missing": {}}
    photos, missing = data["photos"], data["missing"]

    def save():
        OUTPUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n",
                          encoding="utf-8")

    today = date.today()
    old = (today - timedelta(days=RETRY_DAYS)).isoformat()
    queue = [pid for pid in players if pid not in photos and missing.get(pid, "") < old]
    queue = queue[:limit]
    others = optional(full_names, queue)
    for pid in queue:
        try:
            found = sportsdb(*players[pid], others.get(pid, ()))
        except HTTPError as exc:
            if exc.code == 429:
                time.sleep(60)
                continue
            raise
        if found:
            photos[pid] = found
            missing.pop(pid, None)
        else:
            missing[pid] = today.isoformat()
        save()
        if found:
            time.sleep(PAUSE)
    # A Wikimedia completa quem não apareceu na TheSportsDB.
    rest = {pid: players[pid][0] for pid in players if pid not in photos}
    if rest and queue:
        for pid, photo in optional(wikimedia, rest).items():
            photos[pid] = photo
            missing.pop(pid, None)
    save()
    print(f"{len(photos)} de {len(players)} jogadores com foto")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 60)
