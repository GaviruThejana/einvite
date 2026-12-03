# Deployment (free tiers)
**Before deploying:** run `npm run prisma:generate` and `npm run migrate` from `backend` to apply the committed migrations (Render also runs `prisma migrate deploy` during build). The template management migration is `20261203120000_template_management`. Configure `SEED_ADMIN_PASSWORD` and `SEED_CUSTOMER_PASSWORD` (each at least 12 characters) before running `npm run seed`. Never commit `.env` files or use the example passwords in production.
## 1. Supabase
1. Create a project; Settings > Database > copy the **connection string** (URI) as `DATABASE_URL`.
2. Storage > New bucket `invites` > **Public**.
3. Settings > API: copy Project URL (`SUPABASE_URL`) and `service_role` key (`SUPABASE_SERVICE_KEY`; keep secret).
4. Audio and images use the same configured public bucket. Image uploads accept JPEG, PNG, WebP, or GIF up to 5 MB. Audio uploads accept MP3, MP4/M4A, AAC, OGG, WAV, or WebM up to 15 MB. When Supabase credentials are absent the API writes to local `uploads/` and serves `/uploads/`; that fallback is suitable for local development only because hosted instance disks may be ephemeral. Use Supabase Storage for durable production media.
## 2. Render (API)
1. Push repo to GitHub. New > Blueprint > pick repo (uses `render.yaml`).
2. Fill `DATABASE_URL`, `SUPABASE_*`; set `FRONTEND_URL` to your Vercel URL (after step 3).
   `NODE_ENV=production` enables proxy-aware client IP handling for the RSVP throttle. The throttle is in-memory per API process; use a shared Redis-backed limiter before scaling to multiple instances.
3. Deploy; API URL looks like `https://einvite-api.onrender.com`. (Free instances sleep when idle.)
## 3. Vercel (web)
1. Import repo, Root Directory `frontend`, framework Vite.
2. Env: `VITE_API_URL=<Render URL>`. Deploy; `vercel.json` handles SPA routing.
3. Update `FRONTEND_URL` on Render and redeploy.
