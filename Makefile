.DEFAULT_GOAL := help
.PHONY: help serve dev test clean

help:
	@echo "make serve   serve index.html at http://localhost:8000"
	@echo "make dev     run the api/ functions locally with vercel dev"
	@echo "make test    run the test suite (Node built-in test runner)"
	@echo "make clean   remove local Vercel output"

serve:
	python3 -m http.server 8000

dev:
	npx vercel dev

test:
	node --test tests/*.test.js

clean:
	rm -rf .vercel
