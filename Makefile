.PHONY: dev seed test e2e lint solver-debug migrate

dev:
	docker compose up --build

dev-down:
	docker compose down

migrate:
	docker compose exec backend alembic upgrade head

seed:
	docker compose exec backend python -m scripts.seed

test:
	cd backend && python -m pytest tests/ -v
	cd frontend && npm run typecheck

e2e:
	cd e2e && npx playwright test

lint:
	cd backend && ruff check . && ruff format --check .
	cd frontend && npm run lint && npm run typecheck

solver-debug:
	SOLVER_DEBUG=true docker compose exec backend python -m scripts.solver_debug

format:
	cd backend && ruff format .
