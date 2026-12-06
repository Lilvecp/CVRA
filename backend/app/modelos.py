"""Contrato de datos (docs/especificacion-tecnica.md, sección 1).

Si algo cambia aquí, se cambia primero en la especificación.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.telefono import celular_chileno

TipoDeuda = Literal["pagare", "tarjeta", "credito_consumo", "otro"]
MedioContacto = Literal["llamada", "visita", "whatsapp", "sms", "email", "otro"]
EstadoCaso = Literal["nuevo", "analizado", "negociando", "acordado", "pagado"]
Severidad = Literal["alta", "media", "baja"]
Salida = Literal[
    "posiblemente_prescrita",
    "requiere_revision",
    "gastos_excesivos",
    "gastos_improcedentes",
    "infraccion_cobranza",
    "intereses_excesivos",
]
TipoEvento = Literal[
    "caso_creado",
    "ocr_ok",
    "regla_disparada",
    "cita_obtenida",
    "carta_generada",
    "llamada_iniciada",
    "tool_call",
    "oferta_validada",
    "acuerdo_registrado",
    "guardia_bloqueo",
    "pago_creado",
    "pago_confirmado",
    "pago_error",
    "webhook_recibido",
    "suscripcion_creada",
    "suscripcion_confirmada",
    "suscripcion_error",
    "audio_transcrito",
    "alerta_emitida",
    "caso_derivado",
    "caso_tomado",  # D100: el estudio tomó el caso derivado
    "informes_actualizados",  # D98: la persona subió un informe nuevo al mismo caso
    "texto_revisado",  # C-11: un texto de un LLM pasó el segundo revisor (reglas y, si respondió, Inkling)
    "caso_tomado",  # un estudio tomó el caso derivado (D100)
    "negociacion_sin_acuerdo",  # D105: el acreedor no aceptó; queda el motivo y los siguientes pasos
]
Actor = Literal["sistema", "agente_llm", "agente_voz", "usuario"]


# --- Deuda -----------------------------------------------------------------


class Reconocimiento(BaseModel):
    fecha: date
    medio: str


class Contacto(BaseModel):
    """Un contacto de cobranza (llamada, visita, mensaje). Lo usan R04 y R05."""

    fecha_hora: datetime
    medio: MedioContacto
    fuente: str | None = None


class Fuente(BaseModel):
    archivo: str
    pagina: int | None = None
    confianza: float | None = None
    origen: Literal["cmf", "dicom", "otro"] | None = None  # D98: de qué informe salió la deuda


class DeudaIn(BaseModel):
    """Lo que entrega el OCR de Andy, sin id."""

    acreedor: str
    rut_acreedor: str
    operacion: str | None = Field(default=None, description="Número de operación del informe CMF.")
    cobrador: str | None = None
    rut_cobrador: str | None = None
    tipo: TipoDeuda
    monto_capital_clp: int = Field(ge=0)
    gastos_cobranza_cobrados_clp: int = Field(default=0, ge=0)
    dias_atraso_cobro_gastos: int | None = Field(
        default=None, ge=0, description="Días de atraso cuando se cobraron los gastos (R03)."
    )
    fecha_vencimiento: date
    reconocimientos: list[Reconocimiento] = []
    demanda_notificada: bool = False
    fecha_demanda_notificada: date | None = None
    contactos: list[Contacto] = []
    # R09: tasas y fecha del pacto. Si faltan, R09 no se evalúa.
    tasa_interes_anual_pct: float | None = Field(default=None, ge=0, description="Tasa pactada, % anual.")
    tasa_moratoria_anual_pct: float | None = Field(default=None, ge=0, description="Tasa moratoria, % anual.")
    fecha_pacto: date | None = None
    intereses_cobrados_clp: int | None = Field(default=None, ge=0)
    fuente: Fuente | None = None


class Deuda(DeudaIn):
    id: str


# --- Hallazgo ----------------------------------------------------------------


class Articulo(BaseModel):
    norma: str
    art: str
    croma_id: str | None = None


class Hallazgo(BaseModel):
    id: str
    deuda_id: str
    regla: str
    salida: Salida
    articulo: Articulo
    severidad: Severidad
    monto_recalculado_clp: int | None = None
    exceso_clp: int | None = None
    texto: str
    requiere_revision: bool = False


# --- Caso --------------------------------------------------------------------


class Usuario(BaseModel):
    rut: str
    telefono: str
    nombre: str | None = None


EstadoSuscripcion = Literal["pending", "active", "cancelled"]


class Suscripcion(BaseModel):
    """Suscripción mensual de Quita de la persona, cobrada con Payku (docs/embudo.md, C23)."""

    payku_id: str | None = None
    payku_cliente: str | None = None
    estado: EstadoSuscripcion = "pending"
    monto_clp: int
    email: str
    url_registro: str | None = Field(default=None, description="Donde la persona inscribe su tarjeta en Payku.")
    confirmada_en_demo: bool = Field(default=False, description="Activada con el atajo de la demo (D81), no por Payku.")
    # Por dónde quiere las alertas (D96). Todavía no se envía nada: queda elegido para cuando se envíen.
    canal_alertas: Literal["correo", "whatsapp"] = "correo"
    whatsapp_alertas: str | None = None


class SuscripcionIn(BaseModel):
    email: str = Field(max_length=50, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    canal_alertas: Literal["correo", "whatsapp"] = "correo"
    whatsapp: str | None = Field(default=None, max_length=20, description="Celular chileno; obligatorio si canal_alertas es whatsapp.")

    @field_validator("whatsapp")
    @classmethod
    def _celular(cls, v: str | None) -> str | None:
        return celular_chileno(v)

    @model_validator(mode="after")
    def _whatsapp_si_lo_elige(self) -> "SuscripcionIn":
        if self.canal_alertas == "whatsapp" and not self.whatsapp:
            raise ValueError("Para recibir las alertas por WhatsApp, escribe tu celular.")
        return self


class Derivacion(BaseModel):
    """El caso se derivó a un abogado (D84): cuándo y por qué."""

    fecha: datetime
    motivos: list[str]  # prescripcion | demanda | no_cabe | persona
    pedido_por_persona: bool = False
    comentario: str | None = None
    # El estudio lo tomó (D100): la persona lo ve en /mi/{id}/abogado.
    tomada_en: datetime | None = None
    tomada_por: str | None = None
    # WhatsApp que la persona dejó para que el estudio la contacte (opcional, con su consentimiento).
    # Formato +569XXXXXXXX. Solo sale en la ficha del caso, nunca en la bandeja.
    telefono_contacto: str | None = None


class Caso(BaseModel):
    id: str
    usuario: Usuario
    estado: EstadoCaso = "nuevo"
    techo_clp: int | None = Field(default=None, description="Máximo que el usuario autoriza pagar.")
    deudas: list[str] = []
    hallazgos: list[str] = []
    acuerdos: list[str] = []
    pagos: list[str] = []
    eventos: list[str] = []
    plata_defendida_clp: int = 0  # total = cobros_de_mas_clp + posiblemente_prescrito_clp (D89)
    cobros_de_mas_clp: int = 0  # exceso cobrado sobre lo que permite la ley (R02, R03)
    posiblemente_prescrito_clp: int = 0  # capital que depende de que un tribunal declare la prescripción
    simulado: bool = Field(default=False, description="Caso sintético de la bandeja; se declara en el demo.")
    suscripcion: Suscripcion | None = None
    derivacion: Derivacion | None = None


# --- Acuerdo y pago ----------------------------------------------------------


class Validacion(BaseModel):
    ok: bool
    reglas: list[str] = []
    motivos: list[str] = []
    techo_clp: int | None = None


class Acuerdo(BaseModel):
    id: str
    deuda_id: str
    monto_clp: int
    cuotas: int
    condiciones: list[str] = []
    conversation_id: str | None = None
    validacion: Validacion


class Split(BaseModel):
    """El acreedor recibe la cuota completa; los honorarios del estudio van aparte."""

    acreedor_clp: int
    honorarios_estudio_clp: int
    total_clp: int


class Pago(BaseModel):
    id: str
    acuerdo_id: str
    payku_tx: str | None = None
    estado: Literal["pending", "success", "failed"] = "pending"
    split: Split
    beneficiario_verificado: bool
    url_pago: str | None = None
    confirmado_en_demo: bool = Field(default=False, description="Confirmado con el atajo de la demo (D81), no por Payku.")


# --- Evento ------------------------------------------------------------------


class Evento(BaseModel):
    id: str
    caso_id: str
    ts: datetime
    tipo: TipoEvento
    actor: Actor
    payload: dict[str, Any] = {}
    trace_id: str


# --- Peticiones --------------------------------------------------------------


class CasoCrear(BaseModel):
    usuario: Usuario
    techo_clp: int | None = Field(default=None, ge=0)
    deudas: list[DeudaIn] = []


class OfertaIn(BaseModel):
    deuda_id: str | None = Field(
        default=None, description="Opcional si el caso tiene una sola deuda negociable."
    )
    monto_clp: int = Field(ge=0)
    cuotas: int = Field(default=1, ge=1)


class AcuerdoIn(OfertaIn):
    condiciones: list[str] = []
    conversation_id: str | None = None


class PagoIn(BaseModel):
    acuerdo_id: str
    beneficiario_rut: str = Field(description="RUT de quien recibe el pago (R08).")


class CasoCompleto(BaseModel):
    """Todo el caso expandido, para el panel de Camilo."""

    caso: Caso
    deudas: list[Deuda]
    hallazgos: list[Hallazgo]
    acuerdos: list[Acuerdo]
    pagos: list[Pago]
    eventos: list[Evento]


class PlazoPorVencer(BaseModel):
    deuda_id: str
    acreedor: str
    fecha_posible_prescripcion: date
    dias_restantes: int


class ResumenCaso(BaseModel):
    """Fila de la bandeja del estudio (GET /api/estudio/casos)."""

    caso_id: str
    nombre: str | None
    simulado: bool
    estado: EstadoCaso
    deudas: int
    posiblemente_prescritas: int
    interrupciones_r01b: int
    cobros_ilegales: int = 0
    intereses_sobre_tmc: int
    plazos_por_vencer: list[PlazoPorVencer]
    plata_en_juego_clp: int
    plata_defendida_clp: int
    cobros_de_mas_clp: int = 0  # D89: las dos partes de plata_defendida_clp, para no sumar en el front
    posiblemente_prescrito_clp: int = 0
    derivado: bool = False  # D84: derivado a un abogado
    motivos_derivacion: list[str] = []
    tomado: bool = False
