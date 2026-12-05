PY := backend/.venv/bin

.PHONY: setup api test demo

setup:
	python3 -m venv backend/.venv
	$(PY)/pip install -r backend/requirements-dev.txt

api:
	cd backend && MODO_DEMO=1 DB_PATH=data/defensor.db .venv/bin/uvicorn app.main:app --reload --port 8000 $(if $(wildcard backend/.env),--env-file .env)

test:
	cd backend && .venv/bin/pytest -q

demo:
	cd backend && .venv/bin/python scripts/demo.py
