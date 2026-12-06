"""Puente entre la parte de Andy y el backend de Renato.

Una sola fuente de verdad: casos, deudas, hallazgos, acuerdos, pagos y eventos viven en el
store de Renato (`app.eventos.store`). Lo de Andy se usa como servicio:

- OCR (Mistral): `POST /api/casos/desde-ocr` lee el informe y las capturas, crea el caso en el
  store de Renato, corre el motor R01-R09 y la guardia sobre las capturas.
- Documentos (Croma + Mistral + plantillas): `POST /api/casos/{id}/documentos` arma una copia
  del caso en el formato de Andy y genera demanda, carta y reclamo SERNAC con sus citas.
- Voz (ElevenLabs): las tools de `/api/voz/*` leen el caso desde el store de Renato y validan
  y registran acuerdos con el R07 de Renato (`conectar()` redirige esas tres funciones).

Las rutas de casos propias de Andy (`app/agente/router.py`) no se montan: repetían las de Renato.
"""
from __future__ import annotations

import re
import time
import uuid
from datetime import date
from pathlib import Path
from typing import Annotated

import anyio
import httpx
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field

from app import casos as casos_r
from app import limites
from app.agente import casos as casos_a
from app.agente import orquestador
from app.config import PLANTILLAS_DIR
from app.eventos.store import NoEncontrado, store
from app.guardia.guardia import detectar_inyeccion, verificar_pago
from app.modelos import AcuerdoIn, Caso, CasoCrear, DeudaIn, OfertaIn, TipoDeuda, Usuario
from app.ocr import esquema
from app.ocr.mistral_ocr import leer_caso
from app.reglas import motor

router = APIRouter(tags=["puente"])

# Documentos generados por caso (rutas a HTML y PDF en backend/salida/). Solo memoria: se regeneran.
_DOCUMENTOS: dict[str, list[dict]] = {}
# Cuota máxima que cabe en el sueldo (opción "repactar" del plan, R11), por caso del store. Solo memoria:
# la copia de Andy se rearma en cada llamada, así que el techo vive aquí y no en la copia.
_CUOTA_MAX: dict[str, int] = {}
# Casos creados por desde-ocr, que queda abierta a internet a través del front: se borran solos a las
# 24 h y nunca hay más de 200 (D73). caso_id -> instante de creación (time.time()).
_CASOS_PUBLICOS: dict[str, float] = {}
VIDA_CASO_PUBLICO_S = 24 * 3600
MAX_CASOS_PUBLICOS = 200


def _trace(x_trace_id: Annotated[str | None, Header()] = None) -> str:
    return x_trace_id or uuid.uuid4().hex[:16]


Trace = Annotated[str, Depends(_trace)]

_MEDIO_A_RENATO = {"correo": "email"}
_MEDIO_A_ANDY = {"email": "correo"}


def _enmascarar(rut: str) -> str:
    return f"***{rut[-2:]}" if rut else ""


_RUT = re.compile(r"\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b")


def _sin_ruts(texto: str) -> str:
    """D51: en eventos el RUT de destino va enmascarado, solo con el dígito verificador."""
    return _RUT.sub(lambda m: _enmascarar(m.group()), texto)


# --- OCR de Andy -> caso de Renato -------------------------------------------


def deudas_desde_ocr(ocr: esquema.ResultadoOCR) -> list[DeudaIn]:
    """Convierte la salida del OCR al contrato DeudaIn. Los contactos de las capturas quedan en su deuda."""
    por_id = {d.id: d for d in ocr.deudas if d.id}

    def deuda_de(c: esquema.Contacto) -> esquema.Deuda | None:
        if c.deuda_id in por_id:
            return por_id[c.deuda_id]
        nombre = c.cobrador.strip().lower()
        return next((d for d in ocr.deudas if nombre and nombre in (d.cobrador or "").lower()), None)

    salida = []
    for d in ocr.deudas:
        propios = [c for c in ocr.contactos if deuda_de(c) is d]
        reconocimientos = [{"fecha": r.fecha, "medio": r.medio} for r in d.reconocimientos]
        reconocimientos += [{"fecha": c.fecha, "medio": c.medio} for c in propios if c.reconoce_deuda]
        salida.append(DeudaIn.model_validate({
            "acreedor": d.acreedor,
            "rut_acreedor": d.rut_acreedor,
            "cobrador": d.cobrador or None,
            "tipo": d.tipo,
            "monto_capital_clp": d.monto_capital_clp,
            "gastos_cobranza_cobrados_clp": d.gastos_cobranza_cobrados_clp,
            "fecha_vencimiento": d.fecha_vencimiento,
            "reconocimientos": reconocimientos,
            "demanda_notificada": d.demanda_notificada,
            "contactos": [
                {"fecha_hora": f"{c.fecha}T{c.hora}:00-03:00", "medio": _MEDIO_A_RENATO.get(c.medio, c.medio),
                 "fuente": "captura"}
                for c in propios if c.fecha and c.hora
            ],
            "fuente": {**d.fuente.model_dump(), "origen": d.origen} if d.fuente else None,
        }))
    return salida


def _guardia_capturas(caso: Caso, ocr: esquema.ResultadoOCR, trace_id: str) -> None:
    """R08 sobre las capturas: instrucciones inyectadas y cuentas de destino que no son del acreedor."""
    por_id = {d.id: d for d in ocr.deudas if d.id}
    for c in ocr.contactos:
        motivos = [a.texto for a in detectar_inyeccion(c.texto)] if c.texto else []
        deuda = por_id.get(c.deuda_id)
        if c.cuenta_destino and deuda:
            v = verificar_pago(deuda, c.cuenta_destino, [c.texto] if c.texto else [])
            if not v.permitido:
                motivos += [a.texto for a in v.alertas] or ["El destino no es el acreedor del informe CMF."]
        motivos = list(dict.fromkeys(_sin_ruts(m) for m in motivos))
        if motivos:
            store.evento(caso, "guardia_bloqueo", "sistema", trace_id,
                         {"regla": "R08", "motivos": motivos, "beneficiario_rut": _enmascarar(c.cuenta_destino),
                          "fuente": "captura"})


async def _leer(archivo: UploadFile, nombre: str, valido, tipo: str) -> tuple[bytes, str]:
    contenido = await archivo.read(limites.MAX_ARCHIVO + 1)
    if len(contenido) > limites.MAX_ARCHIVO:
        raise HTTPException(413, f"{archivo.filename or nombre} pesa más de {limites.MAX_ARCHIVO // 2**20} MB.")
    if not valido(contenido):
        raise HTTPException(415, f"{archivo.filename or nombre} no es {tipo}.")
    return contenido, archivo.filename or nombre


@router.post("/api/casos/desde-ocr", status_code=201, dependencies=[Depends(limites.OCR)])
async def crear_desde_ocr(
    request: Request,
    trace_id: Trace,
    informe: UploadFile | None = File(None),
    capturas: list[UploadFile] = File(default=[]),
    dicom: UploadFile | None = File(None),
    nombre: str = Form("Cliente nuevo"),
    rut: str = Form("12.345.678-5"),
    telefono: str = Form("+56900000000"),
    techo_clp: int | None = Form(None),
) -> Caso:
    """Informe CMF + DICOM opcional + capturas -> OCR de Andy -> caso en el store de Renato, diagnosticado.
    Abierta a internet por el front: tope por IP y global, solo PDF (informe y DICOM) e imágenes (capturas),
    10 MB por archivo, 8 capturas como máximo, y el caso se borra solo a las 24 h (D73)."""
    if len(capturas) > limites.MAX_CAPTURAS:
        raise HTTPException(413, f"Sube como máximo {limites.MAX_CAPTURAS} capturas.")
    archivo = await _leer(informe, "informe.pdf", limites.es_pdf, "un PDF") if informe else None
    imagenes = [await _leer(c, "captura.png", limites.es_imagen, "una imagen") for c in capturas]
    dic = await _leer(dicom, "informe_dicom.pdf", limites.es_pdf, "un PDF") if dicom else None
    try:
        ocr = await anyio.to_thread.run_sync(leer_caso, archivo, imagenes, dic)
    except httpx.HTTPError:
        # D72: sin datos de reemplazo; la persona ve qué hacer en vez de un 500.
        raise HTTPException(502, "No pudimos leer el informe. Revisa que sea el PDF de la CMF o prueba con el informe de ejemplo.")
    deudas = deudas_desde_ocr(ocr)
    if not deudas:
        raise HTTPException(422, "El OCR no encontró deudas en el informe.")
    datos = CasoCrear(usuario=Usuario(nombre=nombre, rut=rut, telefono=telefono), techo_clp=techo_clp, deudas=deudas)
    return await request.app.state.en_candado(request.app, _guardar_ocr, datos, ocr, trace_id)


def _guardar_ocr(datos: CasoCrear, ocr: esquema.ResultadoOCR, trace_id: str) -> Caso:
    ahora = time.time()
    purgar_casos_publicos(ahora)
    caso = casos_r.crear_caso(store, datos, trace_id, publico=True)
    _CASOS_PUBLICOS[caso.id] = ahora
    _guardia_capturas(caso, ocr, trace_id)
    return casos_r.diagnosticar_caso(store, caso, trace_id)


# --- Sin informe: la persona escribe sus deudas ----------------------------


class DeudaManual(BaseModel):
    """Lo mínimo que la persona sabe de una deuda sin el informe CMF a mano."""

    acreedor: str = Field(min_length=2, max_length=80)
    rut_acreedor: str = Field(default="", max_length=14, description="Vacío si no lo sabe: sin él no se crean cobros (R08).")
    tipo: TipoDeuda
    monto_capital_clp: int = Field(gt=0, le=1_000_000_000)
    gastos_cobranza_cobrados_clp: int = Field(default=0, ge=0, le=1_000_000_000)
    fecha_vencimiento: date
    demanda_notificada: bool = False


class CasoManualIn(BaseModel):
    nombre: str = Field(default="", max_length=60)
    deudas: list[DeudaManual] = Field(min_length=1, max_length=10)


def deudas_manuales(datos: CasoManualIn, hoy: date) -> list[DeudaIn]:
    salida = []
    for i, d in enumerate(datos.deudas, 1):
        rut = d.rut_acreedor.strip()
        if rut and motor.parsear_rut(rut) is None:
            raise casos_r.Invalido(f"El RUT de {d.acreedor} no es válido: revísalo o déjalo vacío.")
        if d.fecha_vencimiento > hoy:
            raise casos_r.Invalido(f"La fecha de {d.acreedor} es futura: escribe desde cuándo no pagas.")
        salida.append(DeudaIn(acreedor=d.acreedor.strip(), rut_acreedor=rut, tipo=d.tipo,
                              monto_capital_clp=d.monto_capital_clp,
                              gastos_cobranza_cobrados_clp=d.gastos_cobranza_cobrados_clp,
                              fecha_vencimiento=d.fecha_vencimiento, demanda_notificada=d.demanda_notificada,
                              fuente={"archivo": "escrita_por_la_persona", "pagina": i, "confianza": None}))
    return salida


@router.post("/api/casos/manual", status_code=201, dependencies=[Depends(limites.MANUAL)])
def crear_manual(datos: CasoManualIn, trace_id: Trace) -> Caso:
    """Sin informe CMF: la persona escribe sus deudas y el caso queda igual que uno de desde-ocr (id
    aleatorio, se borra a las 24 h, diagnosticado). Sin red: corre con el candado de la API (D63)."""
    deudas = deudas_manuales(datos, casos_r.hoy())
    nombre = datos.nombre.strip() or "Cliente nuevo"
    caso_in = CasoCrear(usuario=Usuario(nombre=nombre, rut="12.345.678-5", telefono="+56900000000"), deudas=deudas)
    ahora = time.time()
    purgar_casos_publicos(ahora)
    caso = casos_r.crear_caso(store, caso_in, trace_id, publico=True)
    _CASOS_PUBLICOS[caso.id] = ahora
    return casos_r.diagnosticar_caso(store, caso, trace_id)


_ID_PUBLICO = re.compile(r"^cas_[0-9a-f]{16}$")


def reconstruir_casos_publicos() -> None:
    """Al arrancar con SQLite (D62): vuelve a armar `_CASOS_PUBLICOS` desde el store, por el formato del id
    (`crear_caso(publico=True)`) y la hora del primer evento. Así no reaparecen en la bandeja ni se
    quedan para siempre después de un reinicio (D73)."""
    _CASOS_PUBLICOS.clear()
    for caso in store.casos.values():
        if _ID_PUBLICO.match(caso.id):
            primero = store.eventos.get(caso.eventos[0]) if caso.eventos else None
            _CASOS_PUBLICOS[caso.id] = primero.ts.timestamp() if primero else time.time()


def purgar_casos_publicos(ahora: float) -> None:
    """Borra los casos de desde-ocr con más de 24 h y, si siguen siendo muchos, los más antiguos, hasta
    dejar espacio para uno más. Se llama con el candado tomado (D63)."""
    for caso_id, creado in sorted(_CASOS_PUBLICOS.items(), key=lambda x: x[1]):
        if ahora - creado <= VIDA_CASO_PUBLICO_S and len(_CASOS_PUBLICOS) < MAX_CASOS_PUBLICOS:
            break
        del _CASOS_PUBLICOS[caso_id]
        store.borrar_caso(caso_id)
        _DOCUMENTOS.pop(caso_id, None)
        _CUOTA_MAX.pop(caso_id, None)


# --- Caso de Renato -> caso de Andy (documentos y voz) ------------------------


def caso_para_andy(caso_id: str) -> casos_a.Caso:
    """Copia del caso en el formato de Andy, armada desde el store de Renato."""
    caso = store.caso(caso_id)
    deudas = store.deudas_de(caso)
    hallazgos = store.hallazgos_de(caso)
    copia = casos_a.Caso(
        id=caso.id,
        usuario=casos_a.Usuario(nombre=caso.usuario.nombre or "", rut=caso.usuario.rut, telefono=caso.usuario.telefono),
        estado=caso.estado,
        deudas=[esquema.Deuda(
            id=d.id, acreedor=d.acreedor, rut_acreedor=d.rut_acreedor, cobrador=d.cobrador or "", tipo=d.tipo,
            monto_capital_clp=d.monto_capital_clp, gastos_cobranza_cobrados_clp=d.gastos_cobranza_cobrados_clp,
            fecha_vencimiento=d.fecha_vencimiento.isoformat(),
            reconocimientos=[{"fecha": r.fecha.isoformat(), "medio": r.medio} for r in d.reconocimientos],
            demanda_notificada=d.demanda_notificada,
            fuente=esquema.Fuente(archivo=d.fuente.archivo, pagina=d.fuente.pagina or 1,
                                  confianza=d.fuente.confianza or 1.0) if d.fuente else None,
        ) for d in deudas],
        contactos=[esquema.Contacto(
            deuda_id=d.id, cobrador=d.cobrador or "", fecha=c.fecha_hora.date().isoformat(),
            hora=c.fecha_hora.strftime("%H:%M"), medio=_MEDIO_A_ANDY.get(c.medio, c.medio),
        ) for d in deudas for c in d.contactos],
        hallazgos=[{
            "id": h.id, "deuda_id": h.deuda_id, "regla": h.regla, "severidad": h.severidad, "estado": h.salida,
            "articulo": {"norma": h.articulo.norma, "art": h.articulo.art}, "texto": h.texto,
            "requiere_revision": h.requiere_revision,
            **({"exceso_clp": h.exceso_clp} if h.exceso_clp is not None else {}),
            # Renato: gastos recalculados (R02/R03). Andy: lo máximo cobrable (capital + gastos).
            **({"monto_recalculado_clp": store.deudas[h.deuda_id].monto_capital_clp + h.monto_recalculado_clp}
               if h.regla in ("R02", "R03") and h.monto_recalculado_clp is not None else {}),
        } for h in hallazgos],
        acuerdos=[{
            **a.model_dump(), "condiciones_texto": [orquestador.CONDICIONES.get(c, c) for c in a.condiciones],
            "rut_destino": store.deudas[a.deuda_id].rut_acreedor,
        } for a in (store.acuerdos[i] for i in caso.acuerdos)],
        trace_id=uuid.uuid4().hex[:16],
        plata_defendida_clp=caso.plata_defendida_clp,
    )
    copia.deuda_objetivo = orquestador.elegir_deuda_a_negociar(copia)
    copia.cuota_max_clp = _CUOTA_MAX.get(caso_id)
    return copia


def _supera_cuota(caso: casos_a.Caso, monto_clp: int, cuotas: int) -> dict | None:
    """R11 en la voz para casos del store: ninguna cuota de una repactación supera lo que cabe en el sueldo."""
    techo = _CUOTA_MAX.get(caso.id)
    if not techo or int(cuotas) <= 1:
        return None
    cuota = round(int(monto_clp) / int(cuotas))
    if cuota <= techo:
        return None
    minimas = orquestador.cuotas_sugeridas(int(monto_clp), techo)
    return {"ok": False, "regla": "R11", "tipo": "repactacion", "cuota_clp": cuota, "cuota_max_clp": techo,
            "cuotas_minimas": minimas,
            "motivo": f"La cuota de {casos_a.clp(cuota)} supera lo que la persona puede pagar al mes "
                      f"({casos_a.clp(techo)}). Con {minimas} cuotas sí alcanza."}


def _evento_r11(caso: casos_a.Caso, tipo: str, datos: dict, r11: dict) -> None:
    """R11 corta antes que R07, que es el que deja el evento: sin esto el rechazo no salía en la timeline
    (lo muestra /voz, la página del QR del juez)."""
    store.evento(store.caso(caso.id), tipo, "agente_voz", caso.trace_id or "voz", {
        **datos, "ok": False, "reglas": ["R11"], "motivos": [r11["motivo"]],
        "cuota_clp": r11["cuota_clp"], "cuota_max_clp": r11["cuota_max_clp"], "cuotas_minimas": r11["cuotas_minimas"]})


def _cargar_citas(copia: casos_a.Caso) -> None:
    for d in copia.deudas:
        reglas = {h["regla"] for h in copia.hallazgos_de(d.id)}
        if reglas & set(orquestador.NORMAS):
            copia.citas[d.id] = [c.model_dump() for c in orquestador._citas_para(reglas)]


class DocumentoOut(BaseModel):
    id: str
    tipo: str
    deuda_id: str
    pdf: bool


def _salida(doc: dict) -> DocumentoOut:
    return DocumentoOut(id=doc["id"], tipo=doc["tipo"], deuda_id=doc["deuda_id"], pdf=bool(doc["pdf"]))


def limpiar_documentos() -> None:
    _DOCUMENTOS.clear()
    _CUOTA_MAX.clear()
    _CASOS_PUBLICOS.clear()


def _comprobar_caso(caso: Caso) -> None:
    if store.casos.get(caso.id) is not caso:
        raise HTTPException(409, "El caso cambió durante la generación.")


@router.post("/api/casos/{caso_id}/documentos", status_code=201)
async def generar_documentos(request: Request, caso_id: str, trace_id: Trace) -> list[DocumentoOut]:
    candado = request.app.state.en_candado
    caso, copia = await candado(request.app, lambda: (store.caso(caso_id), caso_para_andy(caso_id)))

    def generar():
        _cargar_citas(copia)
        return orquestador.generar_documentos_caso(copia, casos_r.hoy())

    docs = await anyio.to_thread.run_sync(generar)

    def publicar():
        _comprobar_caso(caso)
        # El acuerdo y la propuesta de repactación salen de sus propios endpoints: regenerar las cartas no los
        # borra (la persona tiene el link "Ver documento" de la propuesta; prueba del barrido, 6 dic).
        propios = [d for d in _DOCUMENTOS.get(caso_id, []) if d["tipo"] in ("acuerdo_pago", "propuesta_repactacion")]
        _DOCUMENTOS[caso_id] = propios + copia.documentos
        for deuda_id, citas in copia.citas.items():
            store.evento(caso, "cita_obtenida", "sistema", trace_id,
                         {"deuda_id": deuda_id, "normas": [f"{c['norma']} art. {c['articulo']}" for c in citas]})
        for doc in docs:
            store.evento(caso, "carta_generada", "agente_llm", trace_id,
                         {k: doc[k] for k in ("id", "tipo", "deuda_id")})
        return [_salida(d) for d in copia.documentos]

    return await candado(request.app, publicar)


@router.get("/api/casos/{caso_id}/documentos")
def listar_documentos(caso_id: str) -> list[DocumentoOut]:
    store.caso(caso_id)
    return [_salida(d) for d in _DOCUMENTOS.get(caso_id, [])]


@router.get("/api/casos/{caso_id}/documentos/{doc_id}")
def ver_documento(caso_id: str, doc_id: str, formato: str = "html"):
    doc = next((d for d in _DOCUMENTOS.get(caso_id, []) if d["id"] == doc_id), None)
    if not doc:
        raise NoEncontrado(f"Documento {doc_id} no existe en el caso {caso_id}.")
    if formato == "pdf" and doc["pdf"]:
        return FileResponse(doc["pdf"], media_type="application/pdf", filename=Path(doc["pdf"]).name)
    html = Path(doc["html"]).read_text(encoding="utf-8")
    # Las plantillas enlazan base.css de forma relativa: servido desde la API, va incrustado.
    css = (PLANTILLAS_DIR / "base.css").read_text(encoding="utf-8")
    return HTMLResponse(html.replace('<link rel="stylesheet" href="base.css">', f"<style>{css}</style>"))


@router.post("/api/casos/{caso_id}/acuerdos/{acuerdo_id}/documento", status_code=201)
async def documento_acuerdo(request: Request, caso_id: str, acuerdo_id: str, trace_id: Trace) -> DocumentoOut:
    def preparar():
        caso = store.caso(caso_id)
        if acuerdo_id not in caso.acuerdos:
            raise NoEncontrado(f"Acuerdo {acuerdo_id} no existe en el caso {caso_id}.")
        pagos = [store.pagos[p] for p in caso.pagos if store.pagos[p].acuerdo_id == acuerdo_id]
        return caso, caso_para_andy(caso_id), pagos[-1].model_dump() if pagos else None

    candado = request.app.state.en_candado
    caso, copia, pago = await candado(request.app, preparar)
    await anyio.to_thread.run_sync(_cargar_citas, copia)
    doc = await anyio.to_thread.run_sync(orquestador.documento_acuerdo, copia, acuerdo_id, pago)

    def publicar():
        _comprobar_caso(caso)
        _DOCUMENTOS.setdefault(caso_id, []).append(doc)
        store.evento(caso, "carta_generada", "agente_llm", trace_id,
                     {k: doc[k] for k in ("id", "tipo", "deuda_id")})
        return _salida(doc)

    return await candado(request.app, publicar)


class PropuestaIn(BaseModel):
    deuda_id: str | None = None
    cuotas: int | None = None
    cuota_max_clp: int | None = None  # la que trae la opción "repactar" de POST /api/plan


@router.post("/api/casos/{caso_id}/propuesta-repactacion", status_code=201)
async def propuesta_repactacion(request: Request, caso_id: str, trace_id: Trace, p: PropuestaIn | None = None) -> dict:
    """Etapa 1, paso 3 de la demo: propuesta de repactación al acreedor (documento + texto corto).

    Andy la redacta y la valida con R07 antes de escribir nada; queda en los documentos del caso.
    Después el front registra el acuerdo con POST /api/casos/{id}/acuerdos y paga con /pagos.
    """
    p = p or PropuestaIn()
    candado = request.app.state.en_candado
    caso, copia = await candado(request.app, lambda: (store.caso(caso_id), caso_para_andy(caso_id)))
    try:
        doc = await anyio.to_thread.run_sync(
            orquestador.propuesta_repactacion, copia, p.deuda_id, p.cuotas, p.cuota_max_clp, casos_r.hoy())
    except KeyError as e:  # deuda_id que no es del caso: antes era un 500
        raise HTTPException(404, str(e).strip("'\"")) from None
    except ValueError as e:
        raise HTTPException(409, str(e)) from None

    def publicar():
        _comprobar_caso(caso)
        _DOCUMENTOS.setdefault(caso_id, []).append(doc)
        store.evento(caso, "carta_generada", "agente_llm", trace_id,
                     {k: doc[k] for k in ("id", "tipo", "deuda_id")})
        return {**_salida(doc).model_dump(), "propuesta": doc["propuesta"], "texto_corto": doc["texto_corto"]}

    return await candado(request.app, publicar)


# --- Voz: tools leen y escriben en el store de Renato -------------------------


def conectar() -> None:
    """Redirige las funciones que usan las tools de voz al store y al R07 de Renato.

    Si el caso no existe en el store de Renato (p. ej. el caso de precalentamiento de Andy),
    se usa lo de Andy sin cambios.
    """
    obtener_andy, validar_andy, registrar_andy = casos_a.obtener, orquestador.validar, orquestador.registrar_acuerdo
    fijar_andy = orquestador.fijar_cuota_max
    resumen_andy = orquestador.resumen_para_voz

    def resumen(caso: casos_a.Caso) -> dict:
        r = resumen_andy(caso)
        if caso.id in store.casos and r.get("deuda_id"):
            c = store.caso(caso.id)
            hs = store.hallazgos_de(c, r["deuda_id"])
            maximo = motor.monto_legal_maximo(store.deudas[r["deuda_id"]], hs)
            # Mismo techo que R07 (D29): el menor entre el mandato del usuario y lo legalmente cobrable.
            r["techo_clp"] = None if motor.bloqueantes(hs) else min(x for x in (c.techo_clp, maximo) if x is not None)
        return r

    def obtener(caso_id: str) -> casos_a.Caso:
        if caso_id in store.casos:
            return caso_para_andy(caso_id)
        return obtener_andy(caso_id)

    def validar(caso: casos_a.Caso, monto_clp: int, cuotas: int = 1, deuda_id: str | None = None) -> dict:
        if caso.id not in store.casos:
            return validar_andy(caso, monto_clp, cuotas, deuda_id)
        if (r11 := _supera_cuota(caso, monto_clp, cuotas)):
            _evento_r11(caso, "oferta_validada", {"deuda_id": deuda_id or caso.deuda_objetivo or None,
                                                  "monto_clp": int(monto_clp), "cuotas": int(cuotas)}, r11)
            return r11
        _, v = casos_r.validar_oferta(store, store.caso(caso.id), OfertaIn(
            deuda_id=deuda_id or caso.deuda_objetivo or None, monto_clp=int(monto_clp), cuotas=int(cuotas),
        ), "voz", "agente_voz")
        return {**v.model_dump(), "motivo": " ".join(v.motivos), "regla": "R07"}

    def registrar(caso: casos_a.Caso, monto_clp: int, cuotas: int, condiciones: list[str] | None,
                  conversation_id: str = "", deuda_id: str | None = None) -> dict:
        if caso.id not in store.casos:
            return registrar_andy(caso, monto_clp, cuotas, condiciones, conversation_id, deuda_id)
        if (r11 := _supera_cuota(caso, monto_clp, cuotas)):
            _evento_r11(caso, "guardia_bloqueo", {"tool": "registrar_acuerdo", "regla": "R11"}, r11)
            return r11
        codigos = list(dict.fromkeys([c for c in (condiciones or []) if c in orquestador.CONDICIONES]
                                     + orquestador.CONDICIONES_MINIMAS))
        try:
            a = casos_r.registrar_acuerdo(store, store.caso(caso.id), AcuerdoIn(
                deuda_id=deuda_id or caso.deuda_objetivo or None, monto_clp=int(monto_clp), cuotas=int(cuotas),
                condiciones=codigos, conversation_id=conversation_id or None,
            ), "voz", "agente_voz")
        except casos_r.Rechazado as e:
            v = e.validacion
            return {"ok": False, "regla": "R07", "motivo": " ".join(v.motivos), **v.model_dump()}
        textos = [orquestador.CONDICIONES[c] for c in codigos]
        return {"ok": True, "acuerdo": {**a.model_dump(), "condiciones_texto": textos},
                "leer_en_voz_alta": f"Acuerdo: {casos_a.clp(monto_clp)} en "
                                    f"{'un pago' if int(cuotas) == 1 else f'{cuotas} cuotas'}. " + " ".join(textos)}

    def fijar_cuota_max(caso: casos_a.Caso, cuota_max_clp: int | None) -> None:
        if caso.id not in store.casos:
            return fijar_andy(caso, cuota_max_clp)
        if cuota_max_clp and cuota_max_clp > 0:  # asignación atómica: no toca el store, no necesita el candado
            _CUOTA_MAX[caso.id] = caso.cuota_max_clp = int(cuota_max_clp)

    casos_a.obtener = obtener
    orquestador.fijar_cuota_max = fijar_cuota_max
    orquestador.validar = validar
    orquestador.registrar_acuerdo = registrar
    orquestador.resumen_para_voz = resumen
