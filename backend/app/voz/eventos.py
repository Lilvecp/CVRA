"""Eventos de la voz en la línea de tiempo del caso.

En la API integrada (main) los casos viven en el store y las tools de voz trabajan sobre una copia
(`puente.caso_para_andy`): un evento escrito en la copia se perdía (la cita, el bloqueo de
verificar_destino, la llamada iniciada y la transcripción no llegaban a `GET /api/casos/{id}/timeline`).
Ahora van al store, con los RUT enmascarados como en D51. En la app local de Andy (dev_andy), el caso
no está en el store y el evento sigue yendo al caso de Andy.
"""
from __future__ import annotations

import re
from typing import Any

from app.agente import casos
from app.eventos.store import store

_RUT = re.compile(r"\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b")


def sin_ruts(valor: Any) -> Any:
    """D51: el RUT queda solo con el dígito verificador (`***-1`), también dentro de listas y textos."""
    if isinstance(valor, str):
        return _RUT.sub(lambda m: "***" + m.group()[-2:], valor)
    if isinstance(valor, dict):
        return {k: sin_ruts(v) for k, v in valor.items()}
    if isinstance(valor, list):
        return [sin_ruts(v) for v in valor]
    return valor


def evento(caso: casos.Caso, tipo: str, actor: str, payload: dict | None = None):
    propio = store.casos.get(caso.id)
    if propio is None:
        return casos.evento(caso, tipo, actor, payload)
    # store.evento tiene su propio candado: sirve también desde sesion-web, que corre sin el candado global.
    return store.evento(propio, tipo, actor, caso.trace_id or "voz", sin_ruts(payload or {}))
