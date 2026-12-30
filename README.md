# Eye Hospital EMR

Illustrative Eye Hospital EMR built with Next.js App Router, TypeScript, Tailwind CSS, PostgreSQL, Prisma, Zod, and React Hook Form.

The supplied `eye-emr-seed.json` is demo master data only. It is not official clinical or pricing data.

## Requirements

- Node.js 20 or newer
- PostgreSQL 15 or newer

## Setup

```powers
Copy-Item .env.example .env
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Open `http://localhost:3000`.

## Environment

- `DATABASE_URL`: PostgreSQL connection string
- `AUTH_SECRET`: random secret of at least 32 characters
- `DEMO_PASSWORD`: optional password used by seed-created demo users

If `DEMO_PASSWORD` is omitted, the seed script generates a random password and prints it once. Set it explicitly for reproducible local credentials. The password is bcrypt-hashed before storage.

## Demo users

The seed creates:

- `frontdesk@demo.local`
- `optometrist@demo.local`
- `doctor@demo.local`
- `counselor@demo.local`
- `billing@demo.local`
- `admin@demo.local`

Use the password printed by `npm run db:seed`, or set `DEMO_PASSWORD` before seeding. Existing users keep their existing password hash when seed reruns.

## Commands

```powers
npm run dev
npm run build
npm run lint
npm run db:generate
npm run db:migrate
npm run db:seed
npm run db:studio
```

## API foundation

- `GET /api/health`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET|POST /api/patients`
- `GET|POST /api/visits`

Protected APIs require the HTTP-only session cookie and enforce role allowlists in server code.

## Vercel deployment

Configure these environment variables in Vercel:

- `DATABASE_URL`: Supabase pooled PostgreSQL connection string, used by application runtime queries.
- `DIRECT_URL`: Supabase direct PostgreSQL connection string, used by Prisma migration commands.
- `AUTH_SECRET`: A random secret of at least 32 characters.
- Do not set `DEMO_PASSWORD` in production.

`npm install` runs `prisma generate` through `postinstall`, and `npm run build` also regenerates the Prisma Client before `next build`. Neither command modifies database schema or seeds data.

Deploy migrations once, from a trusted environment:

```powershell
npx prisma migrate deploy
npx prisma migrate status
```

Do not use `prisma db push`, `prisma migrate reset`, or `npm run db:seed` for a production deployment.
