# Backend: API y motor de reglas

> **Antes de nada, lee [docs/decisiones-renato.md](../docs/decisiones-renato.md):** qué se decidió en la API y las reglas, y por qué.

FastAPI + motor de reglas determinista (sin LLM). Contrato en `docs/especificacion-tecnica.md`.

```bash
make setup   # crea backend/.venv e instala dependencias
make api     # http://localhost:8000  (docs interactivas en /docs)
make test    # 12 casos de la especificación + R06, R07, R08 + flujo HTTP
```

Al arrancar se carga el caso simulado `fixtures/ocr_mock.json` como `cas_01`, ya diagnosticado.
`POST /api/demo/reiniciar` lo vuelve a dejar limpio. El JSON completo de ejemplo está en
`fixtures/caso_ejemplo.json`.

## Endpoints

| Método | Ruta | Para qué |
| --- | --- | --- |
| GET | `/api/salud` | Ping |
| POST | `/api/casos` | Crear caso (`usuario`, `techo_clp`, `deudas` opcionales) |
| GET | `/api/casos` · `/api/casos/{id}` | Listar · ver caso |
| GET | `/api/casos/{id}/completo` | Caso con deudas, hallazgos, acuerdos, pagos y eventos (panel) |
| POST | `/api/casos/{id}/deudas` | Cargar JSON del OCR (lista de deudas) |
| POST · GET | `/api/casos/{id}/diagnostico` | Correr reglas · ver hallazgos |
| POST | `/api/casos/{id}/ofertas/validar` | R07: `{deuda_id?, monto_clp, cuotas}` → `{ok, motivos, techo_clp}` |
| POST | `/api/casos/{id}/acuerdos` | Revalida con R07 y registra; 422 si se rechaza |
| POST | `/api/casos/{id}/pagos` | R08 sobre `beneficiario_rut`; crea el pago (Payku mock por ahora) |
| POST | `/api/casos/{id}/pagos/{pago_id}/simular-confirmacion` | MOCK del webhook de Payku |
| GET | `/api/casos/{id}/timeline` | Línea de tiempo con `trace_id` |
| POST | `/api/demo/reiniciar` | Vuelve al caso simulado |

Errores: 404 no existe, 400 petición inválida, 422 rechazado por una regla (trae `validacion`).
Header opcional `X-Trace-Id` para seguir una operación en la línea de tiempo.

## Variables

| Variable | Default | Uso |
| --- | --- | --- |
| `FECHA_REFERENCIA` | hoy (Chile) | Fecha fija para el motor (`2026-12-06`) |
| `SEMBRAR_DEMO` | `1` | Cargar el caso simulado al arrancar |
| `COMISION_PLATAFORMA_CLP` | `0` | Parte de Defensor en el split (modelo B2B: 0) |
| `CORS_ORIGINS` | `*` | Orígenes permitidos para el front |

Las reglas (plazos, topes, normas, textos) se editan en `app/reglas/reglas.yaml`; la UF en `config/uf.json`.
