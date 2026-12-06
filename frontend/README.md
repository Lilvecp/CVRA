# Front de Defensor

Next.js + Tailwind. Las decisiones están en [docs/decisiones-camilo.md](../docs/decisiones-camilo.md).

## Correr

```bash
make api      # API en :8000 (o la que uses), con backend/.env para Payku real
make front-next   # este front en :3000 (make front es el de diseno/ en :3001)
```

`frontend/.env.local` (no va al repo):

```
BACKEND_URL=http://localhost:8000
# BACKEND_API_KEY=...   solo si la API corre con API_KEY
```

El navegador nunca llama a la API directo: todo pasa por `app/api/backend/[...ruta]`, que agrega `X-Api-Key` en el servidor.

## Pantallas

| Ruta | Qué muestra |
| --- | --- |
| `/` | Inicio: plata protegida, casos recientes y pendientes del estudio (`GET /api/estudio/casos`). Botón para cargar 99 casos simulados |
| `/casos` | Todos los casos con filtros (`?filtro=pres`, `ileg`, …) y búsqueda |
| `/casos/[id]` | Diagnóstico por deuda con sus hallazgos y normas, propuesta de acuerdo validada por R07 y generación del pago (R08) |
| `/casos/[id]/pago/[pagoId]` | QR real de Payku, estado que se refresca cada 3 s con `POST …/verificar`, split y bloqueos R08 |
| `/casos/[id]/cerrado` | Resumen, pago confirmado y línea de tiempo completa del caso |

## Demo rápido

1. `/` → "Cargar 99 casos simulados" → "Abrir caso demo".
2. "Intentar negociar la prescrita" → R07 la bloquea.
3. Validar el monto por defecto → supera el techo. Bajar a 820000 → "Registrar acuerdo".
4. "Simular: un cobrador pide pagar a una cuenta personal" → R08 lo bloquea.
5. "Generar pago Payku" → pagar el QR con la VISA de prueba 4051 8856 0044 6623 (CVV 123, RUT 11.111.111-1, clave 123).
6. La pantalla pasa sola a "Pago confirmado" → "Ver caso cerrado".
