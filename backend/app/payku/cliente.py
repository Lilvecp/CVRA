"""Cliente mínimo de la API de Payku (cobros). Ver docs/decisiones-camilo.md (C04–C10).

Se activa solo si `PAYKU_TOKEN_PUBLICO` está definido; si no, el backend sigue con el pago simulado (D35).
Sin dependencias nuevas: usa urllib.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any, Literal

from app.payku.firma import firmar

EstadoPago = Literal["pending", "success", "failed"]

# C09: el webhook usa success|failed y la API register|pending|success|rejected.
_ESTADOS: dict[str, EstadoPago] = {
    "register": "pending",
    "pending": "pending",
    "success": "success",
    "rejected": "failed",
    "failed": "failed",
}

USER_AGENT = "defensor-de-deudas/0.1"  # C04b: sin User-Agent propio, Cloudflare responde 403.


class PaykuError(RuntimeError):
    pass


def estado_contrato(status_payku: str | None) -> EstadoPago:
    """Traduce el status de Payku al del contrato. Desconocido → pending (nunca se da por pagado)."""
    return _ESTADOS.get((status_payku or "").lower(), "pending")


def configurado() -> bool:
    return bool(os.getenv("PAYKU_TOKEN_PUBLICO"))


def es_sandbox() -> bool:
    """Payku de pruebas (des.payku.cl, el valor por defecto). El atajo de la demo solo corre aquí (D81)."""
    return "://des.payku.cl" in os.getenv("PAYKU_BASE_URL", "https://des.payku.cl/api")


class Payku:
    def __init__(self, base_url: str | None = None, token_publico: str | None = None, token_privado: str | None = None):
        self.base_url = (base_url or os.getenv("PAYKU_BASE_URL", "https://des.payku.cl/api")).rstrip("/")
        self.token_publico = token_publico or os.getenv("PAYKU_TOKEN_PUBLICO", "")
        self.token_privado = token_privado or os.getenv("PAYKU_TOKEN_PRIVADO", "")
        if not self.token_publico:
            raise PaykuError("Falta PAYKU_TOKEN_PUBLICO")

    def _llamar(self, metodo: str, ruta: str, cuerpo: dict[str, Any] | None = None, firmado: bool = False) -> dict:
        headers = {
            "Authorization": f"Bearer {self.token_publico}",
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
        }
        if firmado:
            headers["Sign"] = firmar("/api" + ruta, cuerpo or {}, self.token_privado)
        datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
        req = urllib.request.Request(self.base_url + ruta, data=datos, method=metodo, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                crudo = r.read()
        except urllib.error.HTTPError as e:
            raise PaykuError(f"Payku respondió HTTP {e.code} en {metodo} {ruta}") from e
        except urllib.error.URLError as e:
            raise PaykuError(f"No se pudo conectar con Payku: {e.reason}") from e
        try:
            respuesta = json.loads(crudo or b"{}")
        except ValueError as e:
            raise PaykuError(f"Payku no devolvió JSON en {metodo} {ruta}") from e
        # La API puede responder 200 con status "failed": hay que mirar el JSON.
        if isinstance(respuesta, dict) and respuesta.get("status") == "failed":
            raise PaykuError(f"Payku rechazó {metodo} {ruta}: {respuesta.get('message') or respuesta}")
        return respuesta

    def crear_transaccion(
        self, *, orden: str, monto_clp: int, email: str, asunto: str, url_retorno: str, url_notificacion: str
    ) -> dict:
        """POST /api/transaction. Devuelve {"id": "trx…", "url": "...", "status": "register"}."""
        r = self._llamar(
            "POST",
            "/transaction",
            {
                "email": email,
                "order": orden[:40],
                "subject": asunto[:2000],
                "amount": int(monto_clp),
                "currency": "CLP",
                "payment": 1,  # Webpay
                "urlreturn": url_retorno,
                "urlnotify": url_notificacion,
            },
        )
        if not r.get("id") or not r.get("url"):
            raise PaykuError(f"Respuesta inesperada al crear la transacción: {r}")
        return r

    def obtener_transaccion(self, transaccion_id: str) -> dict:
        """GET /api/transaction/{id}. Es la única fuente de verdad del estado del pago (C08)."""
        return self._llamar("GET", f"/transaction/{transaccion_id}")

    # --- Suscripción (C23) ---------------------------------------------------

    def crear_cliente(self, *, email: str, nombre: str, telefono: str, rut: str | None = None) -> dict:
        """POST /api/suclient. Idempotente por email: repetirlo devuelve el mismo `cl…` (probado el 5 dic)."""
        cuerpo = {"email": email[:50], "name": nombre[:80], "phone": telefono[:20]}
        if rut:
            cuerpo["rut"] = rut[:12]
        r = self._llamar("POST", "/suclient", cuerpo, firmado=True)
        if not r.get("id"):
            raise PaykuError(f"Respuesta inesperada al crear el cliente: {r}")
        return r

    def crear_suscripcion(self, *, plan: str, cliente: str) -> dict:
        """POST /api/sususcription. Devuelve {"id": "su…", "url": "...", "status": "register"}."""
        r = self._llamar("POST", "/sususcription", {"plan": plan, "client": cliente}, firmado=True)
        if not r.get("id") or not r.get("url"):
            raise PaykuError(f"Respuesta inesperada al crear la suscripción: {r}")
        return r

    def obtener_suscripcion(self, suscripcion_id: str) -> dict:
        """GET /api/sususcription/{id}. Única fuente de verdad del estado de la suscripción."""
        return self._llamar("GET", f"/sususcription/{suscripcion_id}", firmado=True)


EstadoSuscripcion = Literal["pending", "active", "cancelled"]

# Estados de Payku: register | active | finish | delete | cancel | suspended.
_ESTADOS_SUSCRIPCION: dict[str, EstadoSuscripcion] = {
    "register": "pending",
    "active": "active",
    "finish": "cancelled",
    "delete": "cancelled",
    "cancel": "cancelled",
    "suspended": "cancelled",
}


def estado_suscripcion(status_payku: str | None) -> EstadoSuscripcion:
    """Desconocido → pending (nunca se da por activa)."""
    return _ESTADOS_SUSCRIPCION.get((status_payku or "").lower(), "pending")


def plan_suscripcion() -> str | None:
    """Id del plan de monto fijo creado en el panel de Payku (la API no crea planes de monto fijo)."""
    return os.getenv("PAYKU_PLAN_ID") or None
