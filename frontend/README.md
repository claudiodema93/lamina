# Lamina frontend (React)

The new page: React, shadcn/ui, Tailwind and i18next. It talks only to the API (`openapi.json`). With a server
that is FastAPI; without one, `web/static/browser.js` answers the same requests from Pyodide. It replaces
`web/static/` once it does everything that page does.

## Develop

```sh
uv run uvicorn lamina.web.app:app --port 8000   # the API, from the repo root
cd frontend && npm install && npm run dev       # the page, on http://localhost:5173
```

Vite sends `api/` and `jobs/` to port 8000.

| Command | What it does |
|---|---|
| `npm run build` | type-checks and builds to `dist/` |
| `npm test` | the unit tests (`node --test`) |
| `npm run lint` | oxlint |
| `npm run api` | rewrites `src/api/schema.d.ts` from `../openapi.json`, after the API changes |

## Where things are

- `src/api/`: the typed client and the tab's client id.
- `src/i18n.ts` and `src/locales/`: the page's own words. The settings' texts and the plan's sentences come from
  the repo's catalogues, `../i18n/*.json`.
- `src/lib/say.ts`: a coded sentence of the plan, said in the page's language. Numbers are written as Python
  writes them.
- `src/components/ui/`: shadcn components, added with `npx shadcn@latest add <name>`.
- `../design-system/lamina/MASTER.md`: the colours, type and layout rules the page follows.
