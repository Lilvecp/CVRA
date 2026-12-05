PY := backend/.venv/bin

.PHONY: setup api test

setup:
	python3 -m venv backend/.venv
	$(PY)/pip install -r backend/requirements-dev.txt

api:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

test:
	cd backend && .venv/bin/pytest -q
