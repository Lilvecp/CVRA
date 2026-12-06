import json

import httpx

from app.croma import cliente


def test_cache_primero_disco_y_respaldo_sin_red(tmp_path, monkeypatch):
    monkeypatch.setattr(cliente, "CACHE_DIR", tmp_path)
    llamadas = []

    def red_ok(ruta, consulta, limite):
        llamadas.append(consulta)
        return [{"name": "37", "text": "texto"}]

    monkeypatch.setattr(cliente, "_post_red", red_ok)
    assert cliente._post("/r", "Ley 19.496 artículo 37", 5) == [{"name": "37", "text": "texto"}]
    assert cliente._post("/r", "Ley 19.496 artículo 37", 5)[0]["name"] == "37"
    assert llamadas == ["Ley 19.496 artículo 37"]  # la segunda vez salió del disco

    def red_caida(*a):
        raise httpx.ConnectError("sin internet")

    monkeypatch.setattr(cliente, "_post_red", red_caida)
    monkeypatch.setenv("CROMA_CACHE", "refrescar")  # aunque se pida refrescar, sin red usa el disco
    assert cliente._post("/r", "Ley 19.496 artículo 37", 5)[0]["text"] == "texto"
    assert json.loads(next(tmp_path.glob("*.json")).read_text())["consulta"] == "Ley 19.496 artículo 37"
