This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Run with Docker Desktop

Start Docker Desktop, then from the repository root run:

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The app source is mounted
into the container for development, so changes are picked up while it runs.
Stop it with `Ctrl+C`, or run `docker compose down` in another terminal.

This Compose setup runs only the Next.js UI. It does not start Supabase or
PostgreSQL, and it does not apply the SQL migration.

## Run the Python API

From the repository root in PowerShell:

```powershell
py -3.13 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000 --env-file backend\.env
```

The health endpoint is available at `http://127.0.0.1:8000/health` and the API
docs at `http://127.0.0.1:8000/docs`. This starter API does not connect to
Supabase until the repository-root `.env.local` is created from `.env.example`
and `backend\.env` from `backend\.env.example`, then filled with local Supabase
values. Do not commit real keys. The API validates the bearer token through
Supabase Auth and reads the caller's active membership through PostgREST/RLS.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
