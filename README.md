# Simple Load Testing (Frontend)

React UI (Vite) for:
- uploading a Postman collection JSON
- starting a k6 run (defaults to **1000 VUs**, configurable in UI)
- viewing the stored `summary.json`

## Run

```bash
cd frontend
npm install
npm run dev
```

The dev server proxies `/api/*` → `http://localhost:3001`.

