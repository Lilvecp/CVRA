"""Esquema de salida del OCR, alineado con el contrato de docs/especificacion-tecnica.md (Deuda).

El mismo modelo genera el JSON schema que se le pasa a Mistral OCR en document_annotation_format.
"""
from typing import Literal

from pydantic import BaseModel, Field


class Reconocimiento(BaseModel):
    fecha: str = Field(description="Fecha ISO AAAA-MM-DD en que el deudor reconoció la deuda")
    medio: str = Field(description="whatsapp, llamada, correo, pago parcial, etc.")


class Fuente(BaseModel):
    archivo: str
    pagina: int = 1
    confianza: float = 1.0


class Deuda(BaseModel):
    id: str = ""
    acreedor: str = Field(description="Institución acreedora tal como aparece en el informe")
    rut_acreedor: str = ""
    numero_operacion: str = Field("", description="Número de operación, contrato o documento de la deuda, si aparece en el informe")
    cobrador: str = Field("", description="Empresa de cobranza, si aparece")
    tipo: Literal["pagare", "tarjeta", "credito_consumo", "otro"] = "otro"
    monto_capital_clp: int = Field(description="Capital adeudado en pesos chilenos, entero")
    gastos_cobranza_cobrados_clp: int = 0
    fecha_vencimiento: str = Field(description="Fecha ISO AAAA-MM-DD del primer vencimiento impago")
    reconocimientos: list[Reconocimiento] = []
    demanda_notificada: bool = False
    dias_mora: int | None = Field(None, description="Días de mora al día del informe, si aparece (o el tramo inferior, p. ej. 30 para '30 a 59 días')")
    origen: Literal["cmf", "dicom", "otro"] = Field("cmf", description="Informe del que sale la deuda")
    fuente: Fuente | None = None


class Contacto(BaseModel):
    """Un contacto de cobranza leído desde una captura (llamada, SMS, WhatsApp)."""
    deuda_id: str = ""
    cobrador: str = ""
    fecha: str = Field(description="AAAA-MM-DD")
    hora: str = Field(description="HH:MM, 24 horas")
    medio: Literal["llamada", "visita", "sms", "whatsapp", "correo", "otro"] = "llamada"
    texto: str = Field("", description="Texto literal del mensaje, si es escrito")
    cuenta_destino: str = Field("", description="Cuenta bancaria o RUT al que piden pagar, si aparece")
    reconoce_deuda: bool = Field(False, description="True si en el mensaje el DEUDOR reconoce la deuda o pide repactar (interrumpe la prescripción)")


class ResultadoOCR(BaseModel):
    deudas: list[Deuda] = []
    contactos: list[Contacto] = []
    texto_crudo: str = ""
    modo: Literal["real", "demo"] = "real"


class _AnotacionInforme(BaseModel):
    """Lo que se le pide a Mistral para el informe CMF."""
    deudas: list[Deuda]


class _AnotacionDicom(BaseModel):
    """Lo que se le pide a Mistral para el informe DICOM de Equifax: cada morosidad publicada
    (acreedor o librador, tipo de documento, monto en pesos y fecha de vencimiento)."""
    deudas: list[Deuda]


class _AnotacionCaptura(BaseModel):
    """Lo que se le pide a Mistral para una captura de cobranza."""
    contactos: list[Contacto]


class NotificacionDemanda(BaseModel):
    """Lo que se saca de la notificación de una demanda (foto o PDF de la cédula / resolución).
    El mismo modelo es el JSON schema que se le pasa a Mistral OCR en document_annotation_format."""
    tribunal: str = Field("", description="Tribunal tal como aparece, p. ej. '1° Juzgado Civil de Santiago'")
    rol: str = Field("", description="Rol de la causa en formato C-1234-2026 (letra, número, año)")
    fecha_notificacion: str = Field("", description="Fecha ISO AAAA-MM-DD en que se notificó a la persona")
    fecha_requerimiento: str = Field("", description="Fecha ISO AAAA-MM-DD del requerimiento de pago, si aparece aparte")
    tipo_juicio: Literal["ejecutivo", "ordinario", "monitorio", "otro"] = Field(
        "otro", description="ejecutivo si hay mandamiento de ejecución y embargo o requerimiento de pago")
    demandante: str = Field("", description="Quien demanda (banco, casa comercial, cesionario)")
    monto_demandado_clp: int | None = Field(None, description="Monto demandado en pesos, entero, solo si aparece")
    fuente: Fuente | None = None
