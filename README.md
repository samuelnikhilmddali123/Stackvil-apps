# Software Hub — Download Center

A universal, minimalist software distribution portal separated into independent `frontend/` (Vercel-ready) and `backend/` (Cloudflare-ready) folders.

## Project Structure

```text
├── frontend/   # React 19 + Vite SPA (dev: http://localhost:5412, deploy: Vercel)
└── backend/    # Node.js + Express + Mongoose API (dev: http://localhost:6700, deploy: Cloudflare)
```

## Local Development

- **Frontend**: `http://localhost:5412` (proxies `/api/*` to `http://localhost:6700`)
- **Backend API**: `http://localhost:6700`

1. **Install dependencies**:
   ```bash
   npm run install:all
   ```

2. **Start both frontend and backend**:
   ```bash
   npm run dev
   ```
   Or run them independently:
   ```bash
   npm run dev:backend   # http://localhost:6700
   npm run dev:frontend  # http://localhost:5412
   ```

3. **Run backend integration tests**:
   ```bash
   npm test
   ```

---

## Deploying Frontend to Vercel (`frontend/`)

1. Import the repository into Vercel and set **Root Directory** to `frontend`.
2. Framework preset: **Vite** (build command `npm run build`, output directory `dist`).
3. Set Environment Variable in Vercel:
   - `VITE_API_URL` = your deployed backend URL (e.g. `https://api.yourdomain.com`, without trailing slash).
4. `frontend/vercel.json` is already configured with SPA rewrites for React Router routes (`/software/:slug`, `/admin`, `/admin/login`).

---

## Deploying Backend to Cloudflare (`backend/`)

The backend uses Express, Mongoose (MongoDB), and streaming file storage. Because Mongoose requires Node.js TCP/runtime support, deploy `backend/` via **Cloudflare Containers** (using `backend/Dockerfile`) or **Cloudflare Tunnel (`cloudflared`)**, paired with **Cloudflare R2** for scalable binary storage:

1. Create a **Cloudflare R2** bucket (e.g. `software-hub-releases`) and generate R2 S3 API credentials.
2. Configure environment variables (see `backend/.env.example`):
   - `PORT=6700`
   - `NODE_ENV=production`
   - `CLIENT_URL=https://your-app.vercel.app` (comma-separated if multiple origins)
   - `MONGODB_URI=<your MongoDB Atlas URI>`
   - `STORAGE_PROVIDER=s3`
   - `S3_BUCKET=software-hub-releases`
   - `S3_REGION=auto`
   - `S3_ENDPOINT=https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com`
   - `S3_ACCESS_KEY_ID=<R2_ACCESS_KEY_ID>`
   - `S3_SECRET_ACCESS_KEY=<R2_SECRET_ACCESS_KEY>`
   - `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`
3. Build/deploy using `backend/Dockerfile` (exposes port `6700`).
