# Gather — E‑Invitation Platform

**Live application:** [https://einvite-icc6-git-main-gaviru.vercel.app/](https://einvite-icc6-git-main-gaviru.vercel.app/)

Gather is a centralized e‑invitation platform for creating, customizing, publishing, and managing event invitations. Customers choose a design, edit event details with a live preview, share a stable public invitation link, and review guest responses. Guests can view published invitations and RSVP without creating an account.

Supported design categories are **Wedding, Birthday, Engagement, Anniversary, and Corporate**. Public invitations include category-specific renderers and can display event details, timelines, galleries, countdowns, and RSVP forms. Admins manage customers, invitation templates, and events; customers manage their own events and guest responses.

## Repository layout

```text
einvite/
├── backend/       NestJS API, Prisma schema/migrations/seed, Vercel function entry
├── frontend/      React/Vite application, invitation renderers and static assets
├── postman/       API collection for local and deployed endpoint checks
├── render.yaml    Optional Render API deployment blueprint
└── DEPLOYMENT.md  Supabase, Render, and Vercel setup notes
```

## Technology and architecture

- **Frontend:** React 18, TypeScript, Vite, React Router, Tailwind CSS, Framer Motion, Recharts, and Lucide icons.
- **Backend:** NestJS 11, TypeScript, class-validator, JWT authentication, and role-based guards.
- **Database:** PostgreSQL through Prisma 5. The schema defines users, invitation templates, events, and RSVPs.
- **Invitation visuals:** React renderers use CSS, SVG, canvas, and Framer Motion for category-specific interactive effects. There is no Three.js package in the current frontend dependency list.
- **Media:** Multer keeps incoming files in memory. With Supabase credentials configured, images and audio are stored in the configured Supabase Storage bucket. Local development can use the backend's `uploads/` directory. On Vercel, where disk is read-only, images can fall back to data URLs when Supabase Storage is not configured; this fallback is limited to 1 MB per image. Vercel audio uploads require Supabase Storage.
- **Authentication:** JWTs are used for admin/customer routes. Public template browsing, published invitation views, and guest RSVPs are unauthenticated. `/admin` and `/dashboard` require their matching roles.

## Features

- Public template browsing by category, per-design preview overlays, and desktop/mobile live preview controls.
- Event creation and editing with live invitation preview, names/title, date and time, venue, map link, note, dress code, timeline, accent color, and category-specific fields.
- Cover and gallery photo selection and upload. Editors support removing the cover and individual gallery items; removed values are cleared from draft/form state and omitted from subsequent saves. The public studio persists unauthenticated drafts in IndexedDB across refresh and sign-in.
- Optional invitation music where supported by configured storage.
- Customer event publishing and sharing, including copy-link and WhatsApp actions.
- Public invitation links use event slugs. Guests can RSVP without logging in; customers/admins can view RSVP summaries and export guest responses.
- Admin management of templates, customers, and events, including event deletion.

## Requirements

- Node.js 22 or newer and npm.
- A PostgreSQL database. Supabase PostgreSQL is supported.
- Supabase Storage credentials for durable hosted media. Without them, local development writes to `backend/uploads/`; Vercel image fallback stores image data in event JSON and is intended only for small images.

## Local development (PowerShell)

From the repository root:

```powershell
npm ci
npm ci --prefix backend
npm ci --prefix frontend
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Fill in the environment values in the two `.env` files (see below). Generate Prisma Client and apply migrations. For a new local database with no migrations applied, use `migrate:dev` and provide an initial migration name:

```powershell
npm run prisma:generate --prefix backend
npm run prisma:validate --prefix backend
npm run migrate:dev --prefix backend -- --name init
npm run seed --prefix backend
```

If the repository migrations have already been created, use `npm run migrate --prefix backend` instead of creating an initial migration. Start both applications from the root:

```powershell
npm run dev
```

The Vite frontend runs at `http://localhost:5173`; the NestJS API runs at `http://localhost:3000`. `npm run dev --prefix frontend` and `npm run dev --prefix backend` can also be run separately. Seeded account emails are `admin@demo.com` and `alice@demo.com`; their passwords are the values configured in `SEED_ADMIN_PASSWORD` and `SEED_CUSTOMER_PASSWORD` before seeding. Never use demo credentials in production.

## Environment variables

Configure these in local `.env` files or the hosting provider's secret/environment settings. Do not commit secrets.

### Backend (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma. |
| `JWT_SECRET` | Secret used to sign/verify JWTs; backend startup requires at least 32 characters. |
| `FRONTEND_URL` | Allowed frontend origin(s); comma-separated origins are supported. |
| `PORT` | Local/server listening port; defaults to 3000 outside Vercel. Vercel supplies its own port/runtime. |
| `SUPABASE_URL` | Supabase project URL for Storage. |
| `SUPABASE_SERVICE_KEY` | Supabase service-role key; keep private. |
| `SUPABASE_BUCKET` | Storage bucket name; defaults to `invites`. Create/configure this bucket in Supabase for durable uploads. |
| `SEED_ADMIN_PASSWORD` | Password for the seeded admin account; required by the seed script. |
| `SEED_CUSTOMER_PASSWORD` | Password for the seeded customer account; required by the seed script. |

### Frontend (`frontend/.env`)

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Base URL of the backend API. Defaults to `http://localhost:3000` in development. Required in the frontend Vercel project; set it to the deployed backend origin (without a route suffix such as `/events/templates`) and redeploy. |

## Build and checks

Run builds individually:

```powershell
npm run build --prefix backend
npm run build --prefix frontend
```

Or use the root build script:

```powershell
npm run build
```

Prisma commands can be run from the repository root with `--prefix backend`, including `npm run prisma:generate --prefix backend`, `npm run prisma:validate --prefix backend`, `npm run migrate:dev --prefix backend`, and `npm run migrate --prefix backend`.

## Deployment

The live frontend is hosted at the URL at the top of this document. Its `VITE_API_URL` must point to the deployed API. The backend contains a Vercel serverless entry at `backend/api/index.ts` and a `backend/vercel.json` configuration; the backend also retains local `npm run dev` and `npm run start` scripts. The repository additionally contains a Render blueprint (`render.yaml`) for a long-running API service. Choose and configure the API host that matches your deployment; set `FRONTEND_URL` to the deployed web origin and keep the database/JWT/storage credentials in that host's environment settings.

For Vercel backend deployments:

1. Deploy `backend/` as the project root so its `vercel.json` and `api/index.ts` are detected. The Vercel build runs `npm run vercel-build` (`prisma generate` plus TypeScript compilation).
2. Set `DATABASE_URL`, `JWT_SECRET`, and `FRONTEND_URL` in Vercel. Apply database migrations with `npm run migrate` from the backend before relying on the deployed API; the Vercel build script does not run migrations.
3. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, and `SUPABASE_BUCKET` for persistent media. Without Storage, small images (up to 1 MB each) are returned as data URLs and stored in event JSON. Multiple large images can exceed serverless request/response payload limits; use Supabase Storage for galleries or larger files. Audio uploads on Vercel require Supabase Storage.
4. Point the frontend's `VITE_API_URL` to the deployed API URL and ensure that origin is allowed by the backend CORS configuration.

For a Render API deployment, review [`DEPLOYMENT.md`](DEPLOYMENT.md) and `render.yaml`. Supabase Storage is recommended for persistent production images and audio; Render's local disk fallback is not a durable media store unless a persistent disk is configured.

## API collection

Import [`postman/einvite-collection.json`](postman/einvite-collection.json) into Postman. Set its `baseUrl` and token variables for the API environment you want to exercise.
