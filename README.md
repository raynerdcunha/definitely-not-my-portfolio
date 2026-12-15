<div align="center">

<img src="images/toast.svg" alt="How to make toast. Ingredients: 1 slice of bread, butter, 30 seconds of patience. Steps: take bread, put it in the toaster, wait 30 seconds, butter it, eat." width="900">

</div>

# butter-on-bread

A static "404 — Site Under Construction" page styled like a portfolio placeholder. The toast recipe card above is the only toast content; it lives in `images/toast.svg` and is used as this README's image.

## What the page does

- Shows a glitching 404 heading and a panel with the date, local time, region, weather and a visitor count.
- Clicking the 404 cycles its glitch colours.
- Typing `toast` anywhere on the page makes toast and egg emoji fall.
- Clicking the stats panel starts a five-second show: emoji rain, a dancing 404, and the page text falling off screen. Everything then resets.

## Viewing it

- Locally: run `make serve` and open http://localhost:8000. The page loads, but the region, weather and visitor count show "Unavailable" or "#???", because the `/api/*` functions only run on Vercel. The stylesheet request to `/api/fonts` also fails locally, so the browser falls back to system fonts.
- Deployed: open the Vercel deployment URL for the project.

## Files

```
index.html     the page: markup, CSS, and inline JavaScript
favicon.ico    tab icon
images/        toast.svg, the recipe card used in this README
api/info.js    GET only; returns region, weather and visit count as JSON
api/fonts.js   GET only; proxies the Space Mono and Syne Google Fonts CSS and files
tests/          Node test suite for api/ and index.html
Makefile       serve, dev, test, clean and help targets (run make help)
README.md      this file
```

## API

- `api/info.js` reads the region and coordinates from Vercel's IP headers, fetches the current temperature from Open-Meteo, and fetches the visit count from abacus.jasoncameron.dev. Requests with `Sec-Fetch-Site: cross-site` get a 403. Any failed lookup returns `null` for that field.
- `api/fonts.js` rewrites the Google Fonts CSS so font files load from this site, and serves the `.woff2` files it is asked for.

## Run and deploy

- `make serve` runs `python3 -m http.server 8000`. Python 3 is required.
- `make dev` runs `npx vercel dev`, which serves the page and the `api/` functions together. Node.js is required.
- `make test` runs the test suite with the Node built-in test runner. Node.js is required.
- `make clean` removes the local `.vercel` output.
- Deploy: import the repository into Vercel. There is no build step. `index.html` is served as a static file and `api/` is deployed as serverless functions.
