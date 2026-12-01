# Deployment (free tiers)
**Before deploying:** run `npm run prisma:generate` and `npm run migrate:dev -- --name init` from `backend` locally, then commit `backend/prisma/migrations` (Render runs `migrate deploy`). Configure `SEED_ADMIN_PASSWORD` and `SEED_CUSTOMER_PASSWORD` (each at least 12 characters) before running `npm run seed`. Never commit `.env` files or use the example passwords in production.
## 1. Supabase
1. Create a project; Settings > Database > copy the **connection string** (URI) as `DATABASE_URL`.
2. Storage > New bucket `invites` > **Public**.
3. Settings > API: copy Project URL (`SUPABASE_URL`) and `service_role` key (`SUPABASE_SERVICE_KEY`; keep secret).
## 2. Render (API)
1. Push repo to GitHub. New > Blueprint > pick repo (uses `render.yaml`).
2. Fill `DATABASE_URL`, `SUPABASE_*`; set `FRONTEND_URL` to your Vercel URL (after step 3).
3. Deploy; API URL looks like `https://einvite-api.onrender.com`. (Free instances sleep when idle.)
## 3. Vercel (web)
1. Import repo, Root Directory `frontend`, framework Vite.
2. Env: `VITE_API_URL=<Render URL>`. Deploy; `vercel.json` handles SPA routing.
3. Update `FRONTEND_URL` on Render and redeploy.
