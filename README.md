<div align="center">

<img src="images/toast.svg" alt="How to make toast. Ingredients: 1 slice of bread, butter, 30 seconds of patience. Steps: take bread, put it in the toaster, wait 30 seconds, butter it, eat." width="900">

</div>

## Run locally

```bash
make serve
```

This serves the page at http://localhost:8000. The functions in `api/` only run on Vercel, so use `make dev` (which runs `npx vercel dev`) to try them locally.

## Files

```
index.html     the page
favicon.ico    tab icon
images/        toast.svg, the README image
api/info.js    visitor info and visit counter, server side
api/fonts.js   web font proxy
Makefile       serve and dev targets
```
