"""Límites para las rutas que quedan abiertas a internet (D73).

Cada ruta cara tiene un tope por IP (ventana de 60 s) y un tope global (ventana de 1 h). El global es el
que de verdad acota el gasto en Mistral: no depende de adivinar bien la IP. En el evento todos comparten
el wifi, así que los topes por IP son holgados.

IP del cliente, en este orden:
1. `X-Cliente-IP`, solo si la petición trae la `API_KEY` correcta: la pone el proxy de Next con la IP
   que Vercel le dio a quien abrió el front (C35). Sin la clave, ese header se ignora.
2. El último valor de `X-Forwarded-For`: lo agrega el proxy de Render. Los de la izquierda los escribe
   quien llama y se pueden inventar.
3. La IP de la conexión.
"""
from __future__ import annotations

import hmac
import os
import threading
import time
from collections import OrderedDict, deque

from fastapi import HTTPException, Request


def ip_cliente(request: Request) -> str:
    clave = os.getenv("API_KEY")
    cliente = request.headers.get("x-cliente-ip", "").strip()
    if clave and cliente and hmac.compare_digest(request.headers.get("x-api-key", ""), clave):
        return cliente[:64]
    reenviada = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
    if reenviada:
        return reenviada[-1][:64]
    return request.client.host if request.client else "?"


class Limite:
    """Ventana deslizante por IP y global. Memoria acotada: guarda a lo más `max_ips` IPs y, al pasarse,
    olvida la que lleva más tiempo sin pedir nada (no borra a todos, así nadie le reinicia el tope a otro)."""

    def __init__(self, nombre: str, por_ip: int, global_por_hora: int, max_ips: int = 5000) -> None:
        self.nombre = nombre
        self.por_ip = por_ip
        self.global_por_hora = global_por_hora
        self.max_ips = max_ips
        self._ips: OrderedDict[str, deque[float]] = OrderedDict()
        self._global: deque[float] = deque()
        self._lock = threading.Lock()

    def revisar(self, ip: str) -> None:
        ahora = time.monotonic()
        with self._lock:
            while self._global and ahora - self._global[0] > 3600:
                self._global.popleft()
            if len(self._global) >= self.global_por_hora:
                raise HTTPException(429, "Hay demasiadas consultas en este momento. Prueba en unos minutos.")
            q = self._ips.get(ip)
            if q is None:
                q = self._ips[ip] = deque()
                while len(self._ips) > self.max_ips:
                    self._ips.popitem(last=False)
            self._ips.move_to_end(ip)
            while q and ahora - q[0] > 60:
                q.popleft()
            if len(q) >= self.por_ip:
                raise HTTPException(429, "Demasiadas consultas seguidas. Espera un minuto.")
            q.append(ahora)
            self._global.append(ahora)

    def __call__(self, request: Request) -> None:
        """Para usar como dependencia de FastAPI: `dependencies=[Depends(LIMITE)]`."""
        self.revisar(ip_cliente(request))

    def reiniciar(self) -> None:
        with self._lock:
            self._ips.clear()
            self._global.clear()


# Mistral OCR por cada informe, DICOM y captura: lo más caro.
OCR = Limite("desde-ocr", por_ip=6, global_por_hora=60)
# Mistral OCR de una foto en el detector público.
IMAGEN = Limite("revisar-imagen", por_ip=10, global_por_hora=120)
# Solo reglas, sin red: el tope es para no dejar que nadie acapare el proceso.
TEXTO = Limite("revisar", por_ip=30, global_por_hora=3000)
# Con explicar=true llama a Mistral para la explicación.
PLAN = Limite("plan", por_ip=30, global_por_hora=600)

# Cada sesión de voz por el navegador gasta minutos de ElevenLabs (C31).
VOZ = Limite("voz/sesion-web", por_ip=5, global_por_hora=30)

# Voxtral por cada audio del cobrador (D75). Hoy solo con API key; queda listo si el front lo abre.
AUDIO = Limite("audio-cobrador", por_ip=6, global_por_hora=60)

# Botón "¿Por qué?" (D76): lista cerrada de artículos y caché, pero Croma igual se consulta si falla.
POR_QUE = Limite("plan/por-que", por_ip=20, global_por_hora=600)

# Link del detector (Firecrawl, D78): cada link gasta crédito de Firecrawl.
LINK = Limite("revisar-link", por_ip=10, global_por_hora=300)

TODOS = (OCR, IMAGEN, TEXTO, PLAN, VOZ, AUDIO, POR_QUE, LINK)

# "Escuchar mi plan" (A-6): cada texto nuevo gasta caracteres de ElevenLabs; los repetidos salen de la caché.
ESCUCHAR = Limite("plan/escuchar", por_ip=10, global_por_hora=120)
TODOS = TODOS + (ESCUCHAR,)

# Nota de voz en el detector público (A-5): cada audio gasta Voxtral. Tope propio, aparte del de AUDIO.
AUDIO_DETECTOR = Limite("revisar-audio", por_ip=6, global_por_hora=60)
TODOS = TODOS + (AUDIO_DETECTOR,)

# Voz del QR del juez (A-2, /voz, D87): cada sesión crea una copia del caso de demo y gasta minutos de ElevenLabs.
# Deudas escritas a mano (sin informe): no gasta OCR, pero crea casos en memoria.
MANUAL = Limite("casos/manual", por_ip=10, global_por_hora=300)
TODOS = TODOS + (MANUAL,)

# D100: "Tomar el caso" desde la ficha del estudio. El proxy de Next solo lo deja pasar con rol estudio.
TOMAR = Limite("derivacion/tomar", por_ip=20, global_por_hora=600)
TODOS = TODOS + (TOMAR,)

VOZ_JUEZ = Limite("voz/demo", por_ip=3, global_por_hora=30)
# Lo que hizo el motor en esa llamada: /voz lo consulta cada 2 s y solo lee memoria.
VOZ_JUEZ_EVENTOS = Limite("voz/demo/eventos", por_ip=120, global_por_hora=20_000)
TODOS = TODOS + (VOZ_JUEZ, VOZ_JUEZ_EVENTOS)

# Subidas a desde-ocr.
MAX_ARCHIVO = 10 * 1024 * 1024
MAX_CAPTURAS = 8
# Cuerpo máximo de una subida, antes de que FastAPI la lea (informe + DICOM + capturas).
MAX_CUERPO = 2 * MAX_ARCHIVO + MAX_CAPTURAS * MAX_ARCHIVO // 2

_IMAGENES = (b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff", b"GIF87a", b"GIF89a")


def es_pdf(contenido: bytes) -> bool:
    return contenido.startswith(b"%PDF-")


def es_imagen(contenido: bytes) -> bool:
    return contenido.startswith(_IMAGENES) or (contenido[:4] == b"RIFF" and contenido[8:12] == b"WEBP") or (
        contenido[4:12] in (b"ftypheic", b"ftypheix", b"ftypmif1", b"ftypmsf1")
    )
