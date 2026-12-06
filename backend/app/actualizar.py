"""Actualizar los informes de un caso (D98): el informe de la CMF del mes siguiente, el DICOM o capturas nuevas.

Antes el informe solo se subía al crear el caso (POST /casos/desde-ocr); para traer uno nuevo había que empezar
de cero y se perdían el acuerdo, el pago y la suscripción. POST /api/casos/{id}/actualizar-informes lee los
archivos con el mismo OCR y los mismos límites que desde-ocr y los une al caso:

- Misma deuda (mismo RUT de acreedor y mismo tipo): se actualiza con lo nuevo y conserva su id, así el acuerdo,
  el pago y la propuesta siguen apuntando a ella. Los reconocimientos y contactos de antes se conservan.
  Del DICOM no se pisa una deuda que ya está en el caso: la CMF trae más detalle (como `unir_dicom`).
- Deuda nueva: se agrega.
- Deuda del caso que no aparece en un informe CMF nuevo: no se borra (puede tener un acuerdo); se informa en
  `ya_no_aparecen` para que la persona confirme si la pagó.
Después se vuelve a diagnosticar el caso entero. Las capturas van con un informe o un DICOM: sin deudas en el
OCR no hay a qué asociar un contacto.
"""
from __future__ import annotations

import anyio
import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from pydantic import BaseModel

from app import casos as casos_r
from app import limites
from app.eventos.store import NoEncontrado, store
from app.modelos import Caso, Deuda, DeudaIn
from app.ocr.mistral_ocr import leer_caso
from app.puente import Trace, _guardia_capturas, _leer, deudas_desde_ocr
from app.reglas import motor


class Actualizacion(BaseModel):
    caso: Caso
    agregadas: list[str]  # acreedores
    actualizadas: list[str]
    ya_no_aparecen: list[str]


def _clave(d: DeudaIn) -> tuple:
    return (motor.parsear_rut(d.rut_acreedor) or d.rut_acreedor.strip().lower(), d.tipo)


def _unir(lista: list, extra: list) -> list:
    vistos = {x.model_dump_json() for x in lista}
    return lista + [x for x in extra if x.model_dump_json() not in vistos]


def _de_dicom(d: DeudaIn) -> bool:
    return bool(d.fuente and d.fuente.origen == "dicom")


def unir_al_caso(caso: Caso, nuevas: list[DeudaIn], trae_informe: bool, trace_id: str) -> Actualizacion:
    existentes = store.deudas_de(caso)
    libres = list(existentes)
    agregar: list[DeudaIn] = []
    agregadas, actualizadas = [], []
    for n in nuevas:
        previa = next((d for d in libres if _clave(d) == _clave(n)), None)
        if previa is None:
            agregar.append(n)
            agregadas.append(n.acreedor)
            continue
        libres.remove(previa)
        if _de_dicom(n) and not _de_dicom(previa):
            continue  # la CMF manda sobre el DICOM
        store.deudas[previa.id] = Deuda(id=previa.id, **{
            **n.model_dump(),
            "reconocimientos": _unir(n.reconocimientos, previa.reconocimientos),
            "contactos": _unir(n.contactos, previa.contactos),
        })
        actualizadas.append(n.acreedor)
    if agregar:
        casos_r.agregar_deudas(store, caso, agregar, trace_id)
    # Un informe CMF nuevo no trae las deudas que solo están en el DICOM: esas no "desaparecen".
    ya_no = [d.acreedor for d in libres if not _de_dicom(d)] if trae_informe else []
    store.evento(caso, "informes_actualizados", "usuario", trace_id,
                 {"agregadas": len(agregadas), "actualizadas": len(actualizadas), "ya_no_aparecen": len(ya_no)})
    casos_r.diagnosticar_caso(store, caso, trace_id)
    return Actualizacion(caso=caso, agregadas=agregadas, actualizadas=actualizadas, ya_no_aparecen=ya_no)


router = APIRouter(tags=["actualizar"])


@router.post("/api/casos/{caso_id}/actualizar-informes", response_model=Actualizacion,
             dependencies=[Depends(limites.OCR)])
async def actualizar_informes(
    request: Request,
    caso_id: str,
    trace_id: Trace,
    informe: UploadFile | None = File(None),
    dicom: UploadFile | None = File(None),
    capturas: list[UploadFile] = File(default=[]),
) -> Actualizacion:
    candado = request.app.state.en_candado
    try:
        await candado(request.app, lambda: store.caso(caso_id))
    except NoEncontrado as e:
        raise HTTPException(404, str(e)) from e
    if not informe and not dicom:
        raise HTTPException(422, "Sube tu informe de la CMF o tu informe DICOM (las capturas van con uno de ellos).")
    if len(capturas) > limites.MAX_CAPTURAS:
        raise HTTPException(413, f"Sube como máximo {limites.MAX_CAPTURAS} capturas.")
    archivo = await _leer(informe, "informe.pdf", limites.es_pdf, "un PDF") if informe else None
    dic = await _leer(dicom, "informe_dicom.pdf", limites.es_pdf, "un PDF") if dicom else None
    imagenes = [await _leer(c, "captura.png", limites.es_imagen, "una imagen") for c in capturas]
    try:
        ocr = await anyio.to_thread.run_sync(leer_caso, archivo, imagenes, dic)
    except httpx.HTTPError:
        raise HTTPException(502, "No pudimos leer el informe. Revisa que sea el PDF de la CMF o del DICOM.")
    nuevas = deudas_desde_ocr(ocr)
    if not nuevas:
        raise HTTPException(422, "No encontramos deudas en lo que subiste.")

    def guardar() -> Actualizacion:
        caso = store.caso(caso_id)
        _guardia_capturas(caso, ocr, trace_id)
        return unir_al_caso(caso, nuevas, archivo is not None, trace_id)

    return await candado(request.app, guardar)
