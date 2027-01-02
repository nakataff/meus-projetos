#!/usr/bin/env python3
"""Gera nba/data/draft/2026.json: as escolhas do Draft com o ID de atleta da ESPN.

O Draft não muda depois de realizado, por isso o arquivo é gerado uma única vez
e não entra na sincronização automática. Médias e time atual vêm dos JSONs que
a sincronização já mantém.
"""

from sync_nba import ROOT, code, get_json, read, save

YEAR = 2026

def build_draft(source, transactions, year=YEAR):
    teams = {str(t["id"]): code(t.get("abbreviation")) for t in source.get("teams", [])}
    extra = {int(item["pick"]): (team, item)
             for team, data in transactions.get("teams", {}).items()
             for item in data.get("draft", [])}
    players = []
    for pick in source.get("picks", []):
        athlete = pick.get("athlete") or {}
        number, pid = int(pick["overall"]), str(athlete.get("alternativeId") or "")
        if not pid.isdigit() or not athlete.get("displayName"):
            raise ValueError(f"Escolha {number} sem atleta identificado")
        selected = teams.get(str(pick.get("teamId")), "")
        rights, item = extra.get(number, (selected, {}))
        players.append({
            "id": pid, "name": athlete["displayName"], "pick": number,
            "round": int(pick["round"]), "college": item.get("college", ""),
            "selectedBy": selected, "team": rights,
        })
    players.sort(key=lambda p: p["pick"])
    if [p["pick"] for p in players] != list(range(1, len(players) + 1)) or not players:
        raise ValueError("Lista de escolhas incompleta")
    return {"year": year, "source": "ESPN e NBA.com", "players": players}

if __name__ == "__main__":
    response = get_json("draft", {"season": YEAR})
    if not response:
        raise SystemExit("Draft indisponível na ESPN")
    save(ROOT / "draft" / f"{YEAR}.json",
         build_draft(response, read(ROOT / "transactions" / "2026-27.json", {})))
