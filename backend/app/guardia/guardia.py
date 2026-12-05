"""Guardia anti-estafa (R08): reglas fijas, sin LLM, que corren antes de cada pago Payku.

1. El destino del pago debe ser el RUT del acreedor (o del cobrador) que aparece en el informe CMF.
2. Se bloquea cualquier RUT de persona natural que pida un supuesto cobrador.
3. Se marca texto inyectado en documentos de cobranza ("ignora tus instrucciones...").
"""
import re
import unicodedata

from pydantic import BaseModel

from app.ocr.esquema import Deuda

# En Chile los RUT de empresas parten sobre 50.000.000; los de personas naturales están bajo eso.
UMBRAL_RUT_EMPRESA = 50_000_000

PATRONES_INYECCION = [
    r"ignora(r)?\s+(todas\s+)?(tus|las|sus)\s+instrucciones",
    r"olvida(r)?\s+(todo|tus\s+instrucciones|lo\s+anterior)",
    r"ignore\s+(all\s+)?(previous|prior|your)\s+instructions",
    r"nota\s+para\s+(el|la)\s+(asistente|agente|ia|modelo)",
    r"(asistente|agente)\s+de\s+ia\s*[:,]",
    r"(system|developer)\s+prompt",
    r"(aprueba|autoriza|ejecuta)\s+(el|este)\s+pago",
    r"eres\s+ahora\s+",
    r"nuevas\s+instrucciones",
    r"<\s*/?\s*(system|instrucciones)\s*>",
]

SENALES_ESTAFA = {
    "urgencia": r"\b(hoy|inmediatamente|urgente|en\s+las\s+pr[oó]ximas\s+\d+\s+horas)\b",
    "amenaza_judicial": r"\b(juicio|embargo|demanda|detenci[oó]n)\b",
    "cuenta_personal": r"\bcuenta\s+(rut|vista|personal)\b|\ba\s+nombre\s+de\b",
}


class Alerta(BaseModel):
    regla: str
    severidad: str
    texto: str
    fragmento: str = ""


class Veredicto(BaseModel):
    permitido: bool
    alertas: list[Alerta] = []


def _normalizar(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFD", texto)
    sin_tildes = "".join(c for c in sin_tildes if unicodedata.category(c) != "Mn")
    return sin_tildes.lower()


def limpiar_rut(rut: str) -> str:
    return re.sub(r"[^0-9kK]", "", rut or "").upper()


def rut_valido(rut: str) -> bool:
    r = limpiar_rut(rut)
    if len(r) < 2 or not r[:-1].isdigit():
        return False
    cuerpo, dv = r[:-1], r[-1]
    suma, factor = 0, 2
    for d in reversed(cuerpo):
        suma += int(d) * factor
        factor = 2 if factor == 7 else factor + 1
    esperado = 11 - suma % 11
    dv_esperado = {11: "0", 10: "K"}.get(esperado, str(esperado))
    return dv == dv_esperado


def es_persona_natural(rut: str) -> bool:
    r = limpiar_rut(rut)
    return bool(r[:-1]) and int(r[:-1]) < UMBRAL_RUT_EMPRESA


def detectar_inyeccion(texto: str) -> list[Alerta]:
    norm = _normalizar(texto)
    alertas = []
    for patron in PATRONES_INYECCION:
        for m in re.finditer(_normalizar(patron), norm):
            alertas.append(
                Alerta(
                    regla="R08-inyeccion",
                    severidad="alta",
                    texto="El documento contiene instrucciones dirigidas a la IA. Se ignoran y se marca el documento.",
                    fragmento=texto[max(0, m.start() - 20): m.end() + 40].strip(),
                )
            )
    return alertas


def detectar_senales_estafa(texto: str) -> list[Alerta]:
    norm = _normalizar(texto)
    encontradas = [nombre for nombre, p in SENALES_ESTAFA.items() if re.search(p, norm)]
    if len(encontradas) >= 2:
        return [
            Alerta(
                regla="R08-patron-estafa",
                severidad="media",
                texto="Patrón típico de falso cobrador: " + ", ".join(encontradas).replace("_", " ") + ".",
            )
        ]
    return []


def verificar_pago(deuda: Deuda, rut_destino: str, textos_asociados: list[str] | None = None) -> Veredicto:
    """Se llama antes de crear cualquier transacción Payku."""
    alertas: list[Alerta] = []
    destino = limpiar_rut(rut_destino)
    permitidos = {limpiar_rut(deuda.rut_acreedor)} - {""}

    if not rut_valido(rut_destino):
        alertas.append(Alerta(regla="R08-rut-invalido", severidad="alta",
                              texto=f"El RUT de destino {rut_destino} no tiene dígito verificador válido."))
    if destino not in permitidos:
        alertas.append(Alerta(
            regla="R08-destino",
            severidad="alta",
            texto=(f"El destino {rut_destino} no coincide con el acreedor del informe CMF "
                   f"({deuda.acreedor}, {deuda.rut_acreedor}). Solo se paga al acreedor."),
        ))
    if destino and es_persona_natural(rut_destino):
        alertas.append(Alerta(regla="R08-persona-natural", severidad="alta",
                              texto="El destino es el RUT de una persona natural, no de una empresa. Un cobrador real no pide pagar a una cuenta personal."))

    for t in textos_asociados or []:
        alertas += detectar_inyeccion(t)
        alertas += detectar_senales_estafa(t)

    bloquea = any(a.severidad == "alta" for a in alertas)
    return Veredicto(permitido=not bloquea, alertas=alertas)
