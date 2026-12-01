# E-Invite project audit

Audit date: 2026-12-01

## Findings and repairs

### Critical

- `backend/prisma/schema.prisma`: one-line Prisma declarations caused P1012 and prevented generation of Prisma enum/model types. Reformatted all enums and models, retaining `Rsvp.dietary`; added a checked-in PostgreSQL initial migration.
- `backend/prisma/migrations/20261201060419_init/migration.sql`: the project had no migration history. Generated the initial migration and applied it to the configured PostgreSQL database.

### Compile

- `backend/prisma/seed.ts`: removed unavailable generated-enum imports, added dotenv loading, valid category/status values, stable upserts for users/templates/event/RSVP, and explicit unique seed passwords. The seed now compiles and was run twice successfully.
- `backend/src/rsvp.ts`: removed the stale Prisma enum import and added CSV formula-injection escaping.
- `backend/package.json`, `backend/tsconfig.build.json`: replaced the vulnerable Nest CLI build dependency with direct TypeScript compilation; retained Node watch mode for development.
- `frontend/package.json`: set ESM mode to remove PostCSS module-type warnings.

### Runtime

- `backend/src/main.ts`: requires a strong configured JWT secret, limits CORS to `FRONTEND_URL`, retains validation and `/uploads` serving.
- `backend/src/auth.ts`: removed the insecure default JWT secret, loads active users and authoritative roles from the database for each token, and adds authenticated current-password verification/change.
- `backend/src/events.ts`: validates the event customer role, prevents customers from changing publication state, preserves ownership checks, and bounds image uploads by size and accepted image MIME types.
- `frontend/src/auth.tsx`: malformed saved user data no longer crashes app startup.
- `frontend/src/Invite.tsx`: unknown template categories now render safely; map links are restricted to HTTP(S); added shared lazy-loaded image galleries and agenda timelines.
- `frontend/src/Dashboard.tsx`: added customer password changes and owner-scoped event detail editing; corrected local date/time conversion.
- `frontend/src/App.tsx`: adds a fallback route and lazy page loading.

### Config

- `backend/package.json`, `backend/package-lock.json`, `frontend/package.json`, `frontend/package-lock.json`, root `package.json`, and root `package-lock.json`: upgraded vulnerable dependencies. `npm audit` reports zero advisories in all three package roots.
- `backend/.env.example`: documents strong JWT and unique seed password settings.
- `postman/einvite-collection.json`: replaced embedded demo passwords with collection variables.
- `README.md`, `DEPLOYMENT.md`: corrected setup guidance for PowerShell, migrations, seed credentials, and deployment.
- `frontend/src/Admin.tsx`: added an admin event edit screen connected to the existing authorized update endpoint.

### Feature gap

- `frontend/src/Admin.tsx`: event edit flow was missing; existing events can now be edited.
- `frontend/src/Dashboard.tsx` and `backend/src/auth.ts`: customer password change and permitted event editing were missing; both are now available with authenticated ownership checks.
- `frontend/src/Invite.tsx` and `frontend/src/Admin.tsx`: invitation galleries and shared agenda timelines were missing; added across all five categories, with uploads limited to eight displayed images.

## Reviewed files with no additional actionable issue found

- Root: `.gitignore`, `render.yaml`, `postman/einvite-collection.json`, `package.json`, `package-lock.json`, `README.md`, `DEPLOYMENT.md`.
- Backend: `.gitignore`, `.env.example`, `tsconfig.json`, `src/app.module.ts`, `src/prisma.service.ts`, `prisma/migrations/migration_lock.toml`.
- Frontend: `.env.example`, `index.html`, `vite.config.ts`, `vercel.json`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`, `src/main.tsx`, `src/index.css`.

The modified files listed under Findings and repairs were reviewed in full. Local `.env` values were not printed; the ignored backend `.env` contains the configured database/JWT settings and generated seed passwords. Generated `node_modules` and build output were not treated as project source; dependency trees were covered by npm audit.

## Verification

- `npx prisma validate`: passed.
- `npx prisma generate`: passed.
- `npx prisma migrate dev --name init`: created/applied the initial migration; `npx prisma migrate status` reports the database up to date.
- `npm run seed`: passed twice against PostgreSQL.
- Root `npm run build`: backend TypeScript build and frontend TypeScript/Vite production build passed.
- Root/backend/frontend npm audits: zero vulnerabilities.
- Live API `GET /events/public/alice-wedding`: HTTP 200.
- Live SPA `GET /invite/alice-wedding`: HTTP 200.
- No lint or test script/configuration exists in this project; no separate lint or test suite was run.
