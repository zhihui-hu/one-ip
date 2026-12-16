.PHONY: dev worker-dev build test
dev: worker-dev
worker-dev:
	$(PNPM) run worker:dev
build:
	$(PNPM) build
test:
	$(PNPM) test
