PY := backend/.venv/bin

.PHONY: setup api test demo humo reiniciar-demo auditoria front front-next

setup:
	python3 -m venv backend/.venv
	$(PY)/pip install -r backend/requirements-dev.txt

api:
	cd backend && MODO_DEMO=1 DB_PATH=data/defensor.db CORS_ORIGINS=$${CORS_ORIGINS:-http://localhost:3000,http://localhost:3001,http://127.0.0.1:3001} .venv/bin/uvicorn app.main:app --reload --port 8000 $(if $(wildcard backend/.env),--env-file .env)

test:
	cd backend && .venv/bin/pytest -q

demo:
	cd backend && .venv/bin/python scripts/demo.py

# Auditoría "cero cifras inventadas" (D78). Con las claves de backend/.env audita la redacción de Mistral.
auditoria:
	cd backend && .venv/bin/python scripts/auditoria.py -n $(or $(N),100)

# Prueba de humo contra el backend desplegado (D74): make humo URL=https://... KEY=<API_KEY>
humo:
	@test -n "$(URL)" -a -n "$(KEY)" || (echo "Uso: make humo URL=https://... KEY=<API_KEY>"; exit 2)
	@cd backend && QUITA_API_KEY="$(KEY)" .venv/bin/python scripts/humo.py "$(URL)"

# Deja la demo limpia (solo cas_01) antes de cada mesa. Desde el front ya no se puede (C29).
reiniciar-demo:
	@test -n "$(URL)" -a -n "$(KEY)" || (echo "Uso: make reiniciar-demo URL=https://... KEY=<API_KEY>"; exit 2)
	@cd backend && QUITA_API_KEY="$(KEY)" .venv/bin/python scripts/humo.py "$(URL)" --reiniciar

# Front de Valentin (diseno/) contra la API de `make api`. Abrir http://localhost:3001/diseno/
# Puerto 3001 (el 3000 queda para el Next.js de Camilo); `make api` ya lo permite por CORS. Solo escucha en este computador.
front:
	@echo "Front en http://localhost:3001/diseno/  (API en http://localhost:8000; ?api=off para datos de ejemplo)"
	python3 -m http.server 3001 --bind 127.0.0.1

# Front Next.js de Camilo (frontend/) en http://localhost:3000
front-next:
	cd frontend && ([ -d node_modules ] || npm install) && npm run dev
