"""Saneamiento determinista del texto "En simple" (la explicación del plan que redacta Inkling o Mistral).

El prompt (opciones.SISTEMA_EXPLICAR) ya pide no anunciar el tuteo ni meter descargos, pero el modelo igual
los escribía: "Te tuteo: …", "Hola, te explico el plan en simple: …", "no doy asesoría legal", "consulta a un
profesional", "no te prometo un resultado". Este módulo los saca después de redactar y al leer la caché.

Solo borra texto, nunca agrega: no puede inventar cifras ni normas (auditoría "cero cifras inventadas"). Aun así
quien llama vuelve a pasar el resultado por revisor.chequeo_reglas. Sin red.

Qué NO saca: "que la revise un abogado" ni "hablar con un abogado" (son acciones del plan, C38), ni las
advertencias sobre lo posiblemente prescrito ("no la pagues ni la reconozcas"), ni frases con montos o
porcentajes, ni "asesoría" o "no reemplaza" sueltos ("la Superir ofrece asesoría gratuita", "Asesorías y
Cobranzas del Sur SpA", "repactar no reemplaza pagar tu cuota"). Ante la duda, deja la frase.
"""
import re

_FLAGS = re.IGNORECASE | re.UNICODE

# Anuncio al comienzo del texto o de una frase: "Hola, te explico el plan en simple:", "Te tuteo:", "En simple:".
_META_INICIO = re.compile(
    r"^\s*(?:hola[,!.]?\s*)?"
    r"(?:(?:te\s+)?tuteo|te\s+voy\s+a\s+tutear|voy\s+a\s+tutearte|te\s+hablo\s+de\s+t[uú]"
    r"|te\s+(?:lo\s+)?explico(?:\s+(?:el|tu)\s+plan)?(?:\s+en\s+(?:simple|corto|palabras\s+simples))?"
    r"|(?:tu\s+plan\s+)?en\s+(?:simple|palabras\s+simples)"
    r"|aqu[ií]\s+(?:va|tienes)(?:\s+tu\s+plan)?(?:\s+en\s+simple)?)"
    r"(?:\s*\([^)]*\))?\s*[:,.;\-—–]\s*",
    _FLAGS,
)

# Descargos y meta-comentarios que no van dentro del texto. Acotados a descargos explícitos: "asesoría" suelta
# (la Superir ofrece asesoría gratuita; "Asesorías y Cobranzas SpA" es un acreedor) y "no reemplaza" suelto
# ("repactar no reemplaza pagar la cuota") son contenido del plan, no descargos.
_DESCARGO = re.compile(
    r"(?:te\s+)?tute(?:o|ar|arte|ando)\b"
    r"|no\s+(?:es|son|constituye|constituyen|pretende\s+ser)\s+(?:una\s+)?asesor[ií]a"
    r"|no\s+soy\s+(?:un[ao]?\s+)?(?:abogad|asesor|profesional|experto)"
    r"|no\s+(?:te\s+)?(?:doy|damos|entrego|entregamos|ofrezco|ofrecemos|puedo\s+dar|podemos\s+dar)\s+"
    r"(?:una\s+)?(?:asesor|consejo|recomendaci)"
    r"|no\s+(?:reemplaza|sustituye|reemplazan|sustituyen)\s+(?:a\s+)?(?:una?\s+|la\s+|el\s+)?"
    r"(?:asesor|revisi[oó]n\s+profesional|consejo\s+profesional|orientaci[oó]n\s+profesional"
    r"|opini[oó]n\s+profesional|ayuda\s+profesional|abogad|profesional)"
    r"|(?:consult[ae]s?|consultar)\s+(?:a|con)?\s*(?:un[ao]?\s+)?(?:profesional|especialista|experto)"
    r"|(?:ayuda|revisi[oó]n|orientaci[oó]n|opini[oó]n)\s+profesional"
    r"|no\s+te\s+(?:prometo|prometemos|puedo\s+prometer|garantizo|aseguro)"
    r"|sin\s+promet(?:erte|er)"
    r"|no\s+(?:puedo|podemos)\s+(?:prometer|garantizar)"
    r"|(?:fines|car[aá]cter)\s+informativ"
    r"|(?:solo|s[oó]lo)\s+(?:es\s+)?informativ"
    r"|(?:es|son)\s+(?:solo\s+|s[oó]lo\s+)?informaci[oó]n\s+general",
    _FLAGS,
)

# Contenido del plan que nunca se borra: el abogado y el "no la pagues ni la reconozcas" de lo posiblemente
# prescrito (C38) y cualquier cifra. Si un descargo comparte frase con esto, solo se recorta la cláusula del
# descargo; si no se puede separar, la frase queda tal cual (el revisor ya la aprobó).
_PROTEGIDO = re.compile(
    r"abogad|no\s+(?:la|lo|las|los)\s+pagues|no\s+pagarl[ao]s?|reconozcas|reconocerl[ao]s?|\$\s?\d|\d\s?%",
    _FLAGS,
)

# Fin de frase seguido de una frase que empieza con mayúscula (o ¿¡). "$78.090" y "art. 17" no cortan.
_CORTE_FRASE = re.compile(r"(?<=[.!?])\s+(?=[¿¡\"“A-ZÁÉÍÓÚÑ])")
_LIMITE_CLAUSULA = re.compile(r"\s*(?:[,;:]|\s[—–-])\s+")
_MIN_PALABRAS = 3
# Un trozo que parte así no se sostiene solo ("Si no entiendes algo."): mejor sacar la frase entera.
_SUBORDINADA = re.compile(r"^(?:si|cuando|como|aunque|mientras|para|antes\s+de|despu[eé]s\s+de|en\s+caso\s+de|porque|ya\s+que)\b",
                          _FLAGS)


def _protegido(trozo: str) -> bool:
    """True si el trozo trae contenido del plan, sin contar el descargo mismo ("no soy abogado" no protege)."""
    return bool(_PROTEGIDO.search(_DESCARGO.sub(" ", trozo)))


def _capitalizar(frase: str) -> str:
    for i, ch in enumerate(frase):
        if ch.isalpha():
            return frase[:i] + ch.upper() + frase[i + 1:]
    return frase


def _terminar(frase: str) -> str:
    frase = frase.rstrip(" ,;:—–-")
    return frase if frase.endswith((".", "!", "?")) else frase + "."


def _limpiar_frase(frase: str) -> str:
    """La frase sin anuncio ni descargo. "" si toda la frase era descargo. Nunca borra contenido protegido."""
    frase = _META_INICIO.sub("", frase, count=1).strip()
    m = _DESCARGO.search(frase)
    if not m:
        return frase
    # 1) El descargo cuelga al final ("…, pero eso no reemplaza una revisión profesional."): queda lo de antes.
    cortes = [c for c in _LIMITE_CLAUSULA.finditer(frase) if c.end() <= m.start()]
    if cortes:
        antes, fuera = frase[:cortes[-1].start()].strip(), frase[cortes[-1].start():]
        if (len(antes.split()) >= _MIN_PALABRAS and not _DESCARGO.search(antes) and not _SUBORDINADA.match(antes)
                and not _protegido(fuera)):
            return _terminar(antes)
    # 2) El descargo va primero y termina en ":" ("Esto no es asesoría: el plan dice…"): queda lo de después.
    dos_puntos = frase.find(":", m.end())
    if dos_puntos != -1:
        despues, fuera = frase[dos_puntos + 1:].strip(), frase[:dos_puntos]
        if len(despues.split()) >= _MIN_PALABRAS and not _DESCARGO.search(despues) and not _protegido(fuera):
            return despues
    # 3) Toda la frase es descargo: fuera. Salvo que traiga contenido protegido: entonces queda como está.
    return frase if _protegido(frase) else ""


def limpiar_explicacion(texto: str) -> str:
    """Quita del texto "En simple" el anuncio del tuteo/explicación y los descargos legales. Solo borra."""
    if not isinstance(texto, str) or not texto.strip():
        return ""
    texto = re.sub(r"\s+", " ", texto).strip()
    frases = [_limpiar_frase(f) for f in _CORTE_FRASE.split(texto)]
    return " ".join(_capitalizar(f) for f in frases if f).strip()


def tiene_anuncio_o_descargo(texto: str) -> bool:
    """True si el texto trae algo que limpiar_explicacion sacaría (para tests y auditorías)."""
    return bool(texto) and limpiar_explicacion(texto) != re.sub(r"\s+", " ", texto).strip()
