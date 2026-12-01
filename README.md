# einvite-system
1. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`. Set `DATABASE_URL`, a unique `JWT_SECRET` of at least 32 characters, and unique seed passwords of at least 12 characters.
2. `npm run install:all`
3. `cd backend && npx prisma migrate dev --name init && npm run seed && cd ..`
4. `npm run dev` -> web http://localhost:5173, api http://localhost:3000
Seeded accounts: `admin@demo.com` and `alice@demo.com` use the passwords you configured in `SEED_ADMIN_PASSWORD` and `SEED_CUSTOMER_PASSWORD`. Sample invite: `/invite/alice-wedding`.
See DEPLOYMENT.md and postman/.
