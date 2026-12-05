# Decisiones de Camilo: front y Payku

**Lee esto primero** si vas a usar, cambiar o preguntar por el front (`frontend/`) o la integración con Payku. Los endpoints del backend están en [backend/README.md](../backend/README.md); las decisiones del backend, en [decisiones-renato.md](decisiones-renato.md).

Las marcadas con ⚠ están pendientes de confirmar.

## Front

| # | Decisión | Por qué |
| --- | --- | --- |
| C01 | Next.js + Tailwind en `frontend/`, desplegado en Vercel | Lo fija el plan de acción |
| C02 | El front llama a la API **desde el servidor de Next**, no desde el navegador, y manda `X-Api-Key` | D48: la clave no puede quedar en el navegador |
| C03 | Mientras no exista la API real, se trabaja contra `MODO_DEMO=1` (`cas_01`) y `POST /api/demo/reiniciar` | D07: avanzar las pantallas sin OCR ni claves |

## Payku

| # | Decisión | Por qué |
| --- | --- | --- |
| C04 | API del sandbox: `https://des.payku.cl/api`. El panel para sacar tokens está en `https://sandbox.payku.com` (Integraciones → Tokens). Tokens en `backend/.env`, nunca en el repo | Probado el 5 dic: con estos tokens `des.payku.cl/api` responde y `sandbox.payku.com/api` da 404 |
| C04b | Mandar siempre un header `User-Agent` propio | Sin él, Cloudflare responde 403 a clientes como `urllib` de Python |
| C04c | Crear una transacción responde `status: register` con `id` (`trx…`) y `url` de pago. Al consultarla queda `pending` hasta que se paga | Probado el 5 dic. Ojo: el `GET` devolvió `order: null` aunque se mandó; no usar `order` para cruzar el pago con el caso, usar el `id` de Payku |
| C05 | `Sign` = HMAC-SHA256 hex con el token privado sobre `urlencode(path)&k1=v1&...`, con las claves en orden alfabético, **valores codificados para URL** y excluyendo los que sean objeto o arreglo. Corregido en `app/payku/firma.py` y probado con el vector oficial (`/api/suclient` → `c9c86202…dd12bb`). Ver D59 | La versión sin codificar los valores daba otra firma: toda llamada firmada (suscripciones, anulaciones, mall, payouts) habría fallado |
| C06 | ⚠ La integración vive en `backend/app/payku/` | El estado del caso está en el backend (D03) y el webhook tiene que actualizarlo. Confirmar con Renato |
| C07 | Flujo: `POST /api/maclient` (acreedor) → `POST /api/maaffiliation` (split) → `POST /api/transaction` → URL de pago y QR. Plan B: transacción normal + `POST /api/wallet/payout` | ⚠ No está verificado que el marketplace funcione en sandbox |
| C08 | Un pago está confirmado **solo** si `GET /api/transaction/{id}` responde `success`. El webhook `urlnotify` solo dispara esa consulta | El webhook no trae una firma que se pueda verificar. Calza con D52 |
| C09 | Estados: `register` y `pending` → `pending`; `success` → `success`; `rejected` y `failed` → `failed` | El webhook usa `success\|failed` y la API `register\|pending\|success\|rejected` |
| C10 | ⚠ `urlnotify` necesita una URL pública: backend desplegado o un túnel | Payku no puede llamar a `localhost` |
| C11 | ⚠ El split es entre el acreedor y los honorarios del estudio, con comisión de Defensor en $0 | D33 y demo-y-pitch.md. Alinear con Valentin la animación de la pantalla 5 |

## Pendiente de mi parte

- Base del front y pantallas 1 y 2 contra `MODO_DEMO`.
- Cliente de Payku con `Sign` y `test_payku_sign.py`.
- Marketplace en sandbox o plan B, y webhook con verificación por `GET`, reemplazando el mock de D35.
- Pantallas 3, 4 y 5.

Si cambias una de estas decisiones, actualiza este archivo en el mismo commit.
