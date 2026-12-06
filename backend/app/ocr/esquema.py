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


class TramoMora(BaseModel):
    """Una columna de mora de una fila del informe, con su encabezado tal como aparece impreso."""
    tramo: str = Field(description="Encabezado literal de la columna de mora, p. ej. '30 a 59 días', "
                                   "'90 o más días de atraso', '1 a menos de 2 años' o 'Menos de 30 días'")
    monto_clp: int = Field(description="Monto de ese tramo en pesos, entero sin puntos ni signo $")


class FilaInforme(BaseModel):
    """Una fila de deuda del Informe de Deudas de la CMF, en el formato antiguo o en el del REDEC.
    Es solo lo impreso: app.ocr.mistral_ocr.normalizar_informe la convierte en Deuda sin LLM
    (tramo -> días de mora, tipo de crédito -> tipo, fecha del impago estimada si no aparece)."""
    acreedor: str = Field(description="Institución acreedora tal como aparece (razón social), sin el RUT")
    rut_acreedor: str = Field("", description="RUT de la institución solo si aparece impreso; si no, vacío")
    numero_operacion: str = Field("", description="Número o código de la operación, si aparece")
    tipo_credito: str = Field("", description="Tipo de crédito tal como aparece, p. ej. 'Consumo', 'Vivienda', "
                                              "'Comercial', 'Créditos de consumo en cuotas', 'tarjetas de crédito', "
                                              "'líneas de crédito o sobregiros'")
    tipo_deudor: Literal["directa", "indirecta"] = Field(
        "directa", description="'indirecta' si la fila está en la sección de deuda indirecta (codeudor, fiador o aval)")
    monto_total_clp: int | None = Field(None, description="Monto total de la fila ('Total del crédito', 'Monto total' "
                                                          "o 'Monto actual') en pesos, entero")
    monto_al_dia_clp: int | None = Field(None, description="Monto al día o vigente en pesos, entero. En el formato "
                                                           "antiguo es la columna '0 a 29 días de atraso'")
    tramos_mora: list[TramoMora] = Field([], description="Una entrada por cada columna de mora con monto mayor que cero")
    mora_actual_dias: int | None = Field(None, description="Días de mora solo si el informe los muestra como número "
                                                           "(p. ej. 'Mora actual: 170 días'); si no, null. No lo calcules")
    fecha_vencimiento: str = Field("", description="Fecha AAAA-MM-DD del primer vencimiento impago solo si aparece "
                                                   "impresa; si no, vacío. No uses la fecha de otorgamiento")


class _AnotacionInforme(BaseModel):
    """Lo que se le pide a Mistral para el Informe de Deudas de la CMF: el formato antiguo (tramos 0 a 29,
    30 a 59, 60 a 89 y 90 o más días) y el del REDEC (Ley 21.680, desde abril de 2026: monto al día y
    nueve tramos de mora, de menos de 30 días a 4 años o más)."""
    formato: Literal["redec", "cmf_antiguo", "otro"] = Field(
        "otro", description="'redec' si el documento dice Registro de Deuda Consolidada, REDEC o Ley 21.680; "
                            "'cmf_antiguo' si es el Informe de Deudas de la CMF con tramos 0 a 29, 30 a 59, "
                            "60 a 89 y 90 o más días; si no, 'otro'")
    fecha_informacion: str = Field("", description="Fecha AAAA-MM-DD a la que está actualizada la información "
                                                   "('Información al', 'Información actualizada al'); si no aparece, "
                                                   "la fecha de emisión")
    deudas: list[FilaInforme] = Field(description="Cada fila de deuda, directa e indirecta. Sin filas de totales "
                                                  "y sin créditos, líneas o cupos disponibles: no son deudas")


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
