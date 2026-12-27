"""Atualiza tabela, resultados e artilharia do Brasileirão 2026 a partir da ESPN.

Mantém as rodadas já registradas em brasileirao.json (a ESPN não informa a
rodada) e acrescenta placar, data e o código da partida, usado pela página de
jogo para buscar escalação, estatísticas e lances.
"""
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import json

from sync_players import SPORT, request_json

HERE = Path(__file__).resolve().parent
TARGET = HERE / "brasileirao.json"
PLAYERS = HERE / "player-stats-2026.json"
GAMES = HERE / "player-games-2026.json"
STANDINGS = "https://site.api.espn.com/apis/v2/sports/soccer/bra.1/standings?season=2026"
BR = ZoneInfo("America/Sao_Paulo")


def team_names(players):
    return {row["espnTeamId"]: club for club, row in players["teams"].items()}


def card_counts():
    """Vermelhos e amarelos por clube (código ESPN), somados das escalações."""
    data = json.loads(GAMES.read_text(encoding="utf-8"))
    team, red, yellow = (data["columns"].index(k) for k in ("team", "redCards", "yellowCards"))
    totals = {}
    for rows in data["players"].values():
        for row in rows:
            count = totals.setdefault(row[team], [0, 0])
            count[0] += row[red] or 0
            count[1] += row[yellow] or 0
    return totals


def head_to_head(club, rival, found):
    """Saldo de gols do clube nos confrontos diretos."""
    balance = 0
    for pair, sign in (((club, rival), 1), ((rival, club), -1)):
        score = found.get(pair, {}).get("score", [None, None])
        if score[0] is not None:
            balance += sign * (score[0] - score[1])
    return balance


def standings(payload, names, found, cards):
    rows = []
    for entry in payload["children"][0]["standings"]["entries"]:
        stats = {s["name"]: int(s["value"]) for s in entry["stats"] if "value" in s}
        rows.append([names[str(entry["team"]["id"])], *(stats[k] for k in (
            "points", "gamesPlayed", "wins", "ties", "losses", "pointDifferential", "pointsFor"))])
    # Critérios da CBF: pontos, vitórias, saldo, gols marcados, confronto direto
    # (só entre dois clubes), menos vermelhos e menos amarelos.
    def main_key(row):
        return -row[1], -row[3], -row[6], -row[7]

    def full_key(row):
        tied = [r[0] for r in rows if main_key(r) == main_key(row) and r[0] != row[0]]
        direct = -head_to_head(row[0], tied[0], found) if len(tied) == 1 else 0
        return *main_key(row), direct, *cards.get(codes[row[0]], [0, 0])

    codes = {club: code for code, club in names.items()}
    rows = sorted(rows, key=full_key)
    return [
        [str(i), club, str(pts), str(played), str(w), str(d), str(lost), f"{balance:+d}"]
        for i, (club, pts, played, w, d, lost, balance, _) in enumerate(rows, 1)
    ]


def fixtures(events, names):
    """Um registro por confronto; um jogo adiado perde para a nova data."""
    found = {}
    for event in sorted(events, key=lambda e: e["date"]):
        sides = {c["homeAway"]: c for c in event["competitions"][0]["competitors"]}
        pair = tuple(names.get(str(sides[s]["team"]["id"])) for s in ("home", "away"))
        status = event["status"]["type"]
        if None in pair or (status["name"] == "STATUS_POSTPONED" and pair in found):
            continue
        done = bool(status.get("completed"))
        if pair in found and found[pair]["done"] and not done:
            continue
        start = datetime.fromisoformat(event["date"].replace("Z", "+00:00")).astimezone(BR)
        found[pair] = {
            "done": done, "id": str(event["id"]), "date": start.strftime("%d/%m/%Y %H:%M"),
            "score": [int(sides[s]["score"]) for s in ("home", "away")] if done else [None, None],
        }
    return found


def scorers(players, limit=10):
    """Artilheiros pelos números individuais já coletados."""
    rows = [
        (int(p["goals"]), p["name"], club)
        for club, row in players["teams"].items() for p in row["players"] if p.get("goals")
    ]
    rows.sort(key=lambda r: (-r[0], r[1]))
    return [[str(i), name, club, str(goals)] for i, (goals, name, club) in enumerate(rows[:limit], 1)]


def main():
    previous = json.loads(TARGET.read_text(encoding="utf-8"))
    players = json.loads(PLAYERS.read_text(encoding="utf-8"))
    names = team_names(players)
    events = []
    for month in range(1, 13):
        # A ESPN recusa o ano inteiro de uma vez; mês a mês funciona.
        events += request_json(f"{SPORT}/scoreboard?limit=300&dates=2026{month:02d}").get("events", [])
    found = fixtures(events, names)
    table = standings(request_json(STANDINGS), names, found, card_counts())

    matches = []
    for old in previous["matches"]:
        round_no, home, away, *_ = old
        new = found.get((home, away))
        if new is None:
            matches.append(list(old))
            continue
        matches.append([round_no, home, away, *new["score"], new["date"], new["id"]])

    if len(table) != 20 or len(matches) != 380:
        raise ValueError("Edição incompleta")
    for row in table:
        if int(row[3]) != sum(map(int, row[4:7])):
            raise ValueError(f"Tabela inconsistente: {row}")
    played = sum(int(row[3]) for row in table)
    if played != 2 * sum(m[3] is not None for m in matches):
        raise ValueError("Tabela e resultados em estágios diferentes")

    pending = [m for m in matches if m[3] is None]
    pending.sort(key=lambda m: datetime.strptime(m[5], "%d/%m/%Y %H:%M") if m[5] else datetime.max)
    updated = {
        "table": table,
        "goals": scorers(players),
        "games": [f"{m[5]} · {m[1]} × {m[2]}" for m in pending[:10]] or ["Temporada encerrada"],
        "matches": matches,
    }
    if any(previous.get(key) != value for key, value in updated.items()):
        updated["checked"] = datetime.now(BR).strftime("%d/%m/%Y")
        TARGET.write_text(json.dumps(updated, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
