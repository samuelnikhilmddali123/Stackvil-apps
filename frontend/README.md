# Software Hub — Frontend

React + Vite frontend for **Software Hub – Download Center**.

## Local Development

```bash
npm install
npm run dev
```

Runs on `http://localhost:5412` and proxies `/api/*` to `http://localhost:6700`.

## Deploying to Vercel

1. Framework Preset: **Vite**
2. Build Command: `npm run build`
3. Output Directory: `dist`
4. Environment Variable:
   - `VITE_API_URL` = your deployed backend URL (e.g. `https://api.yourdomain.com`, without trailing slash)
