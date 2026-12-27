"""xG do DE LA CAL: a chance de cada finalização virar gol.

Usa a posição do chute e o tipo do lance que a ESPN publica. Os pesos ficam em
xg-model-2026.json e são os mesmos usados pela página de jogo (match-2026.js).
"""
from pathlib import Path
import json
import math

MODEL = json.loads((Path(__file__).resolve().parent / "xg-model-2026.json").read_text(encoding="utf-8"))
KINDS = ("shot-", "goal", "penalty---")


def position(x: float, y: float) -> tuple[float, float]:
    """Campo de 0 a 100 atacando para x=100. A ESPN alterna duas escalas."""
    return (100 - 50 * x, 100 * y) if x <= 1 else (x, y)


def shot_xg(play: dict) -> float | None:
    kind = (play.get("type") or {}).get("type") or ""
    if not kind.startswith(KINDS) or play.get("shootout"):
        return None
    if kind.startswith("penalty"):
        return MODEL["penalty"]
    if play.get("fieldPositionX") is None or play.get("fieldPositionY") is None:
        return None
    x, y = position(play["fieldPositionX"], play["fieldPositionY"])
    dx, dy = max((100 - x) * 1.05, 0.3), (y - 50) * 0.68
    distance = math.hypot(dx, dy)
    angle = math.atan2(7.32 * dx, dx * dx + dy * dy - 3.66 ** 2)
    if angle < 0:
        angle += math.pi
    text = play.get("text") or ""
    header = float("header" in text)
    features = {
        "intercept": 1, "distance": distance, "logDistance": math.log(distance), "angle": angle,
        "header": header, "headerDistance": header * distance,
        "throughBall": "through ball" in text, "cross": "with a cross" in text or "headed pass" in text,
        "fastBreak": "fast break" in text,
        "directFreeKick": "direct free kick" in text or kind == "goal---free-kick",
        # "corner" sozinho não serve: aparece em "bottom left corner", o canto do gol.
        "setPiece": "following a corner" in text or "following a set piece" in text,
    }
    return 1 / (1 + math.exp(-sum(MODEL["weights"][k] * v for k, v in features.items())))
