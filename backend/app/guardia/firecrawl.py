"""Lee el texto de un link (aviso, página de "limpiamos tu DICOM") con Firecrawl para pasarlo al detector.

Antes de llamar se valida la URL: solo http/https y nunca hosts privados, localhost ni IPs internas (anti-SSRF).
La clave va en FIRECRAWL_API_KEY (backend/.env); sin clave el endpoint responde 503.
"""
import ipaddress
import socket
from urllib.parse import urlsplit

import httpx

from app.config import env, modo_demo
from app.guardia.guardia import MAX_TEXTO

FIRECRAWL_URL = "https://api.firecrawl.dev/v2/scrape"
TIMEOUT_S = 10.0
HOSTS_PROHIBIDOS = {"localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback", "metadata.google.internal"}
SUFIJOS_PROHIBIDOS = (".localhost", ".local", ".internal", ".lan", ".home", ".intranet", ".corp")


class LinkInvalido(ValueError):
    """La URL no es http/https o no se puede interpretar."""


class LinkBloqueado(ValueError):
    """La URL apunta a una red privada o interna."""


class LecturaFallida(RuntimeError):
    """Firecrawl no pudo leer la página."""


def clave() -> str:
    """Clave de Firecrawl, o "" si falta o si DEFENSOR_MOCK=1."""
    return "" if modo_demo("FIRECRAWL_API_KEY") else env("FIRECRAWL_API_KEY")


def _resolver(host: str) -> list[str]:
    try:
        return list({info[4][0] for info in socket.getaddrinfo(host, None)})
    except (socket.gaierror, UnicodeError) as e:
        raise LinkInvalido("No encontramos ese sitio. Revisa el link.") from e


def _ip_interna(ip: str) -> bool:
    try:
        d = ipaddress.ip_address(ip.split("%")[0])
    except ValueError:
        return True
    if isinstance(d, ipaddress.IPv6Address) and d.ipv4_mapped:
        d = d.ipv4_mapped
    return not d.is_global or d.is_multicast


def validar_url(url: str) -> str:
    url = (url or "").strip()
    if not url or len(url) > 2048 or any(c.isspace() for c in url):
        raise LinkInvalido("Pega un link completo, que empiece con http:// o https://.")
    try:
        partes = urlsplit(url)
        _ = partes.port  # valida el puerto
    except ValueError as e:
        raise LinkInvalido("Ese link no es válido.") from e
    if partes.scheme.lower() not in ("http", "https"):
        raise LinkInvalido("Solo revisamos links que empiezan con http:// o https://.")
    if partes.username or partes.password:
        raise LinkInvalido("Ese link trae usuario o clave: no lo abrimos.")
    host = (partes.hostname or "").rstrip(".").lower()
    if not host:
        raise LinkInvalido("Ese link no tiene sitio web.")
    if host in HOSTS_PROHIBIDOS or host.endswith(SUFIJOS_PROHIBIDOS):
        raise LinkBloqueado("Ese link apunta a una red interna. Solo revisamos sitios públicos.")
    try:
        ips = [str(ipaddress.ip_address(host))]
    except ValueError:
        if "." not in host:
            raise LinkBloqueado("Ese link apunta a una red interna. Solo revisamos sitios públicos.")
        ips = _resolver(host)
    if not ips or any(_ip_interna(ip) for ip in ips):
        raise LinkBloqueado("Ese link apunta a una red interna. Solo revisamos sitios públicos.")
    return url


def leer_link(url: str, clave_api: str) -> str:
    """Devuelve el texto principal de la página (markdown), recortado a MAX_TEXTO."""
    try:
        r = httpx.post(
            FIRECRAWL_URL,
            headers={"Authorization": f"Bearer {clave_api}"},
            json={"url": url, "formats": ["markdown"], "onlyMainContent": True, "timeout": int(TIMEOUT_S * 1000)},
            timeout=TIMEOUT_S,
        )
    except httpx.HTTPError as e:
        raise LecturaFallida("No pudimos abrir ese link a tiempo. Prueba pegando el texto.") from e
    if r.status_code >= 400:
        raise LecturaFallida("No pudimos leer esa página. Prueba pegando el texto.")
    try:
        datos = r.json().get("data") or {}
    except ValueError as e:
        raise LecturaFallida("No pudimos leer esa página. Prueba pegando el texto.") from e
    texto = (datos.get("markdown") or "").strip()
    return texto[:MAX_TEXTO]
