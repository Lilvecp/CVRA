"""Derivar a un abogado: cuándo y a quién (D84). POST /api/casos/{id}/derivar.

Cuándo (determinista, desde el motor):
- deuda posiblemente prescrita (R01, R06) o con un reconocimiento que revisar (R01b): la prescripción se alega
  en juicio (art. 2493 CC);
- demanda notificada: el plazo para oponerse es corto (art. 459 CPC);
- deuda que no cabe repactar: ni en 24 cuotas (D82) la cuota entra en lo que la persona puede pagar al mes;
- la persona lo pide.

A quién:
1. Red de abogados verificados de `config/abogados.json`: SIMULADA ("estamos validando con…"), precio fijo
   publicado y sin cobro por adelantado. Cada oferta pasa por la guardia R12; la que no pasa no se muestra.
2. Corporación de Asistencia Judicial: orientación gratuita; representación en juicio solo si se cumplen sus
   requisitos de focalización (evaluación socioeconómica). Sus páginas no dicen que tomen juicios de cobranza:
   se dice tal cual (revisado el 6 dic 2026 en cajmetro.cl).

El caso derivado queda marcado (`Caso.derivacion`) y aparece en la bandeja del estudio, también si se creó
desde internet: la persona lo pidió o aceptó. En la bandeja, esos casos no muestran el nombre.

WhatsApp (D95): cada abogado trae su `whatsapp` para que la persona le escriba (wa.me, sin API), y la persona
puede dejar su `telefono` al derivarse para que el estudio le escriba. Ese número se guarda solo con su
consentimiento y sale en la ficha del caso, nunca en la bandeja.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from functools import lru_cache

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

from app import limites
from app.config import BACKEND_DIR
from app.eventos.store import NoEncontrado
from app.guardia.guardia import detectar_chanta
from app.modelos import Derivacion
from app.telefono import celular_chileno

CUOTAS_MAX = 24  # mismo tope de la propuesta (D82)
RUTA_ABOGADOS = BACKEND_DIR / "config" / "abogados.json"

CORPORACIONES = [
    {"nombre": "Corporación de Asistencia Judicial Metropolitana", "zona": "Región Metropolitana y otras",
     "url": "https://www.cajmetro.cl/"},
    {"nombre": "Corporación de Asistencia Judicial de Atacama, Coquimbo y Valparaíso", "zona": "Atacama, Coquimbo y Valparaíso",
     "url": "https://cajval.cl/"},
    {"nombre": "Corporación de Asistencia Judicial de Tarapacá y Antofagasta", "zona": "Arica y Parinacota, Tarapacá y Antofagasta",
     "url": "https://www.cajta.cl/"},
    {"nombre": "Corporación de Asistencia Judicial del Biobío", "zona": "Biobío, Ñuble, Araucanía, Los Ríos, Los Lagos y Aysén",
     "url": "https://www.cajbiobio.cl/"},
]


class SolicitudDerivar(BaseModel):
    pide: bool = Field(default=False, description="La persona pide un abogado aunque no haga falta según el motor.")
    acepta: bool = Field(default=False, description="La persona acepta la derivación que propone el motor.")
    comentario: str | None = Field(default=None, max_length=500)
    telefono: str | None = Field(default=None, max_length=20,
                                 description="WhatsApp de la persona para que el estudio la contacte (opcional, celular chileno).")

    @field_validator("telefono")
    @classmethod
    def _celular_chileno(cls, v: str | None) -> str | None:
        return celular_chileno(v)



class Motivo(BaseModel):
    tipo: str  # prescripcion | demanda | no_cabe | persona
    deuda_id: str | None = None
    acreedor: str | None = None
    texto: str
    norma: str | None = None


class DeudaFicha(BaseModel):
    id: str
    acreedor: str
    tipo: str
    capital_clp: int
    gastos_cobranza_clp: int
    fecha_vencimiento: str
    demanda_notificada: bool


class HallazgoFicha(BaseModel):
    regla: str
    deuda_id: str
    texto: str
    norma: str


class Ficha(BaseModel):
    deudas: list[DeudaFicha]
    hallazgos: list[HallazgoFicha]
    borrador_demanda: str  # cómo obtenerlo: el estudio lo genera con POST /api/casos/{id}/documentos


class Abogado(BaseModel):
    id: str
    nombre: str
    region: str
    servicio: str
    precio_fijo_clp: int
    cobro: str
    incluye: str
    whatsapp: str | None = None  # para que la persona le escriba directo (wa.me); en la demo, un número del equipo
    simulado: bool = True


class Opciones(BaseModel):
    red_quita: list[Abogado]
    red_quita_nota: str
    asistencia_judicial: list[dict]
    asistencia_judicial_nota: str


class Resultado(BaseModel):
    caso_id: str
    derivado: bool  # hace falta un abogado (hay motivos o la persona lo pidió)
    registrado: bool = False  # la persona aceptó o pidió: el caso queda derivado y aparece en /estudio
    telefono_contacto: str | None = None  # el WhatsApp que dejó la persona al derivarse, si dejó uno
    motivos: list[Motivo]
    resumen: str
    ficha: Ficha | None = None
    opciones: Opciones | None = None


@lru_cache(maxsize=1)
def _red() -> tuple[dict, ...]:
    datos = json.loads(RUTA_ABOGADOS.read_text(encoding="utf-8"))
    return tuple(datos["abogados"])


def red_para(tipos: set[str]) -> list[Abogado]:
    """Abogados de la red cuya especialidad calza con algún motivo y cuya oferta pasa la guardia R12."""
    salida = []
    for a in _red():
        if not tipos & set(a["especialidad"]):
            continue
        if detectar_chanta(f"{a['servicio']}. {a['cobro']} {a['incluye']}"):
            continue  # R12: cobro por adelantado o promesas de borrar DICOM: no se ofrece
        salida.append(Abogado(**{k: a[k] for k in Abogado.model_fields if k in a}))
    return salida


def motivos(deudas, hallazgos, cuota_max_clp: int | None, pide: bool) -> list[Motivo]:
    por_deuda: dict[str, set[str]] = {}
    for h in hallazgos:
        por_deuda.setdefault(h.deuda_id, set()).add(h.regla)
    salida: list[Motivo] = []
    for d in deudas:
        reglas = por_deuda.get(d.id, set())
        base = {"deuda_id": d.id, "acreedor": d.acreedor}
        if d.demanda_notificada:
            salida.append(Motivo(tipo="demanda", **base, norma="Código de Procedimiento Civil, art. 459",
                                 texto="Te notificaron una demanda: el plazo para oponerse es corto y hace falta un abogado."))
        if reglas & {"R01", "R06", "R01b"}:
            texto = ("Hay un reconocimiento que pudo interrumpir la prescripción: un abogado tiene que revisarlo."
                     if "R01b" in reglas else
                     "Está posiblemente prescrita: la prescripción se alega ante un juez, con abogado.")
            salida.append(Motivo(tipo="prescripcion", **base, texto=texto,
                                 norma="Código Civil, art. 2518" if "R01b" in reglas else "Código Civil, art. 2493"))
        elif cuota_max_clp and d.monto_capital_clp / CUOTAS_MAX > cuota_max_clp and not d.demanda_notificada:
            salida.append(Motivo(tipo="no_cabe", **base, norma="Ley 20.720",
                                 texto=(f"Ni en {CUOTAS_MAX} cuotas la cuota cabe en lo que puedes pagar al mes. "
                                        "Conviene revisar con un abogado una renegociación (Ley 20.720) u otra salida.")))
    if pide:
        salida.append(Motivo(tipo="persona", texto="Pediste hablar con un abogado."))
    return salida


def armar(caso_id: str, deudas, hallazgos, ms: list[Motivo]) -> Resultado:
    if not ms:
        return Resultado(caso_id=caso_id, derivado=False, motivos=[],
                         resumen=("Por ahora tu caso no necesita un abogado: Quita puede reclamar y negociar por ti. "
                                  "Si igual quieres hablar con uno, pídelo y te derivamos."))
    ficha = Ficha(
        deudas=[DeudaFicha(id=d.id, acreedor=d.acreedor, tipo=d.tipo, capital_clp=d.monto_capital_clp,
                           gastos_cobranza_clp=d.gastos_cobranza_cobrados_clp,
                           fecha_vencimiento=d.fecha_vencimiento.isoformat(), demanda_notificada=d.demanda_notificada)
                for d in deudas],
        hallazgos=[HallazgoFicha(regla=h.regla, deuda_id=h.deuda_id, texto=h.texto,
                                 norma=f"{h.articulo.norma}, art. {h.articulo.art}") for h in hallazgos],
        borrador_demanda=("Si hay una deuda posiblemente prescrita, el borrador de demanda se genera con "
                          f"POST /api/casos/{caso_id}/documentos y queda en la ficha del estudio."))
    tipos = {m.tipo for m in ms}
    opciones = Opciones(
        red_quita=red_para(tipos),
        red_quita_nota=("Estamos validando nuestra red de abogados verificados: estos estudios y precios son de "
                        "referencia (simulados). Precio fijo publicado y sin cobro por adelantado."),
        asistencia_judicial=CORPORACIONES,
        asistencia_judicial_nota=("Gratis para orientarte. Para representarte en un juicio piden cumplir requisitos de "
                                  "focalización (una evaluación socioeconómica). Pregúntales si toman tu caso de "
                                  "cobranza: sus páginas no lo dicen."))
    resumen = (f"Te derivamos a un abogado por {len(ms)} motivo{'s' if len(ms) > 1 else ''}. "
               "Le llega tu ficha con las deudas y lo que encontró el motor, cada cosa con su norma.")
    return Resultado(caso_id=caso_id, derivado=True, motivos=ms, resumen=resumen, ficha=ficha, opciones=opciones)


router = APIRouter(tags=["derivar"])


@router.post("/api/casos/{caso_id}/derivar", response_model=Resultado, dependencies=[Depends(limites.PLAN)])
async def endpoint_derivar(request: Request, caso_id: str, s: SolicitudDerivar | None = None) -> Resultado:
    from app import puente
    from app.main import en_candado, store

    s = s or SolicitudDerivar()

    def hacer() -> Resultado:
        c = store.caso(caso_id)
        deudas, hallazgos = store.deudas_de(c), store.hallazgos_de(c)
        previa = c.derivacion
        # Si ya lo pidió antes, "Pediste hablar con un abogado" sigue siendo un motivo al volver a la pantalla.
        pidio = s.pide or bool(previa and previa.pedido_por_persona)
        ms = motivos(deudas, hallazgos, puente._CUOTA_MAX.get(caso_id), pidio)
        r = armar(caso_id, deudas, hallazgos, ms)
        if previa and not (s.acepta or s.pide):
            # Consultar de nuevo (recargar la pantalla) no borra ni repite la derivación: la muestra como está.
            r.registrado = True
            r.telefono_contacto = previa.telefono_contacto
            return r
        # Solo con el consentimiento de la persona (acepta o pide) el caso queda derivado y sale en /estudio.
        if r.derivado and (s.acepta or s.pide):
            r.registrado = True
            c.derivacion = Derivacion(fecha=datetime.now(timezone.utc), motivos=[m.tipo for m in ms],
                                      pedido_por_persona=s.pide, comentario=s.comentario,
                                      telefono_contacto=s.telefono,
                                      # Si un estudio ya lo había tomado, volver a aceptar no se lo quita (D97).
                                      tomado_por=previa.tomado_por if previa else None,
                                      tomado_en=previa.tomado_en if previa else None)
            r.telefono_contacto = s.telefono
            store.evento(c, "caso_derivado", "usuario" if s.pide else "sistema", "derivar",
                         {"motivos": sorted({m.tipo for m in ms}), "abogados_ofrecidos": len(r.opciones.red_quita),
                          "dejo_telefono": s.telefono is not None})
        return r

    try:
        return await en_candado(request.app, hacer)
    except NoEncontrado as e:
        raise HTTPException(404, str(e)) from e


# --- El estudio toma el caso (D97) --------------------------------------------------------------------------
ESTUDIO_POR_DEFECTO = "Un estudio de la red Quita"


class SolicitudTomar(BaseModel):
    estudio: str | None = Field(default=None, max_length=80, description="Nombre del estudio que toma el caso.")


class Toma(BaseModel):
    caso_id: str
    tomado_por: str
    tomado_en: datetime


@router.post("/api/casos/{caso_id}/tomar", response_model=Toma, dependencies=[Depends(limites.PLAN)])
def endpoint_tomar(caso_id: str, s: SolicitudTomar | None = None) -> Toma:
    """El estudio toma un caso derivado. Idempotente: el primero que lo toma queda registrado y se repite tal cual.
    Sin derivación (sin consentimiento de la persona) no hay nada que tomar: 409."""
    from app.main import store

    try:
        c = store.caso(caso_id)
    except NoEncontrado as e:
        raise HTTPException(404, str(e)) from e
    d = c.derivacion
    if d is None:
        raise HTTPException(409, "Este caso no está derivado: la persona no aceptó ir a un abogado.")
    if d.tomado_en is None:
        nombre = " ".join((s.estudio if s and s.estudio else "").split()) or ESTUDIO_POR_DEFECTO
        c.derivacion = d.model_copy(update={"tomado_por": nombre, "tomado_en": datetime.now(timezone.utc)})
        store.evento(c, "caso_tomado", "usuario", "tomar", {"estudio": nombre})
        d = c.derivacion
    return Toma(caso_id=caso_id, tomado_por=d.tomado_por or ESTUDIO_POR_DEFECTO, tomado_en=d.tomado_en)
