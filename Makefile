PY := backend/.venv/bin

.PHONY: setup api test demo humo reiniciar-demo despertar auditoria evaluacion fallos fallos-reales tasas contador front front-next api-sin-red front-build front-sin-red escala

setup:
	python3 -m venv backend/.venv
	$(PY)/pip install -r backend/requirements-dev.txt

api:
	cd backend && MODO_DEMO=1 DB_PATH=data/defensor.db CORS_ORIGINS=$${CORS_ORIGINS:-http://localhost:3000,http://localhost:3001,http://127.0.0.1:3001} .venv/bin/uvicorn app.main:app --reload --port 8000 $(if $(wildcard backend/.env),--env-file .env)

test:
	cd backend && .venv/bin/pytest -q --junitxml=.pytest_cache/resultados.xml
	$(PY)/python backend/scripts/metricas_tecnicas.py

demo:
	cd backend && .venv/bin/python scripts/demo.py

# Auditoría "cero cifras inventadas" (D79). Con las claves de backend/.env audita la redacción de Mistral.
auditoria:
	cd backend && .venv/bin/python scripts/auditoria.py -n $(or $(N),100)

# Evaluación del motor con verdad conocida: detección y precisión por regla, casos límite y ms por caso. Sin red.
evaluacion:
	cd backend && .venv/bin/python scripts/evaluacion_motor.py --n $(or $(N),100) --semilla $(or $(SEMILLA),42)

# Prueba de escala: 10.000 casos sintéticos con la misma evaluación, sin pisar el JSON de 100 casos.
escala:
	cd backend && .venv/bin/python scripts/evaluacion_motor.py --n $(or $(N),10000) --semilla $(or $(SEMILLA),42) --salida config/evaluacion_escala.json

# El motor contra el juez: fallos reales de prescripción de pagarés (Croma + Mistral). Necesita red y claves.
fallos:
	cd backend && .venv/bin/python scripts/fallos_vs_motor.py -n $(or $(N),40)

# Cosechador de sentencias reales por tema contra el motor (Croma + Mistral). Necesita red y claves.
# make fallos-reales TEMA=r01-pagare|r02-r03-gastos|todos [N=40] [CONCURRENCIA=4] [MAX_CREDITOS=800]
# Caché local (ignorada por git) en backend/cache/fallos/; salida en backend/config/fallos_reales/.
fallos-reales:
	@test -n "$(TEMA)" || (echo "Uso: make fallos-reales TEMA=r01-pagare|r02-r03-gastos|todos [N=40]"; exit 2)
	cd backend && .venv/bin/python scripts/fallos_reales.py --tema $(TEMA) -n $(or $(N),40) --concurrencia $(or $(CONCURRENCIA),4) --max-creditos $(or $(MAX_CREDITOS),800)

# Contador con informes CMF reales (D80): solo el agregado, nada por persona. Necesita MISTRAL_API_KEY.
# Tasas oficiales por API: verifica config/tmc.json contra la CMF y muestra TMC y promedio del Banco Central
# mes a mes. Para bajar promedios: backend/.venv/bin/python backend/scripts/tasas_oficiales.py bcch --serie CODIGO
tasas:
	cd backend && .venv/bin/python scripts/tasas_oficiales.py cmf; .venv/bin/python scripts/tasas_oficiales.py resumen

contador:
	@test -n "$(DIR)" || (echo "Uso: make contador DIR=<carpeta con un PDF por persona> [DICOM=1]"; exit 2)
	cd backend && .venv/bin/python scripts/contador.py "$(DIR)" $(if $(DICOM),--dicom)

# Prueba de humo contra el backend desplegado (D74): make humo URL=https://... KEY=<API_KEY>
humo:
	@test -n "$(URL)" -a -n "$(KEY)" || (echo "Uso: make humo URL=https://... KEY=<API_KEY>"; exit 2)
	@cd backend && QUITA_API_KEY="$(KEY)" .venv/bin/python scripts/humo.py "$(URL)"

# Deja la demo limpia (solo cas_01) antes de cada mesa. Desde el front ya no se puede (C29).
reiniciar-demo:
	@test -n "$(URL)" -a -n "$(KEY)" || (echo "Uso: make reiniciar-demo URL=https://... KEY=<API_KEY>"; exit 2)
	@cd backend && QUITA_API_KEY="$(KEY)" .venv/bin/python scripts/humo.py "$(URL)" --reiniciar

# Render despierto durante las mesas (R-12): GET /api/salud cada 10 min (CADA=segundos). Ctrl+C para parar.
# make despertar URL=https://quita-api-7ier.onrender.com [CADA=600]. Guía del día: docs/checklist-mesas.md
despertar:
	@test -n "$(URL)" || (echo "Uso: make despertar URL=https://... [CADA=600]"; exit 2)
	@cd backend && .venv/bin/python scripts/despertar.py "$(URL)" --cada $(or $(CADA),600)

# Front de Valentin (diseno/) contra la API de `make api`. Abrir http://localhost:3001/diseno/
# Puerto 3001 (el 3000 queda para el Next.js de Camilo); `make api` ya lo permite por CORS. Solo escucha en este computador.
front:
	@echo "Front en http://localhost:3001/diseno/  (API en http://localhost:8000; ?api=off para datos de ejemplo)"
	python3 -m http.server 3001 --bind 127.0.0.1

# Front Next.js de Camilo (frontend/) en http://localhost:3000
front-next:
	cd frontend && ([ -d node_modules ] || npm install) && npm run dev

# Plan B sin red (C-10): la demo completa en este computador, sin internet. Guía: docs/plan-b-sin-red.md
# Antes del evento, con internet: `make front-build` una vez. En la mesa: `make api-sin-red` y `make front-sin-red`
# en dos terminales y abrir http://localhost:3000. Payku simulado, OCR, voz y LLM en modo demo; solo memoria.
CLAVE_LOCAL := demo-sin-red
PUERTO_API ?= 8000
PUERTO_FRONT ?= 3000

api-sin-red:
	cd backend && MODO_DEMO=1 DEFENSOR_MOCK=1 API_KEY=$(CLAVE_LOCAL) PAYKU_TOKEN_PUBLICO= PAYKU_TOKEN_PRIVADO= PAYKU_PLAN_ID= .venv/bin/uvicorn app.main:app --port $(PUERTO_API)

front-build:
	cd frontend && ([ -d node_modules ] || npm install) && npm run build

front-sin-red:
	cd frontend && BACKEND_URL=http://localhost:$(PUERTO_API) BACKEND_API_KEY=$(CLAVE_LOCAL) npm run start -- -p $(PUERTO_FRONT)
