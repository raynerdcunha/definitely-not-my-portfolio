.PHONY: serve dev

serve:
	python3 -m http.server 8000

dev:
	npx vercel dev
