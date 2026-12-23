# Discovery Studio

Guided product discovery. Clients answer questions, and Discovery Studio turns their own words into requirements they approve.

## Run it locally

You need Node 22.12 or later, and Docker.

```bash
npm install
npm run db:start            # local Supabase on ports 55420 to 55429
npx supabase status         # shows the local keys
```

Copy `.env.example` to `.env.local`, add the publishable and secret keys, then run the app. Emails go to a local test inbox and never leave your computer.

```bash
npm run dev
```

| Address                          | What it is             |
| -------------------------------- | ---------------------- |
| http://localhost:3000            | App                    |
| http://localhost:3000/styleguide | Shared components      |
| http://localhost:3000/api/health | App and database check |
| http://localhost:55423           | Supabase Studio        |
| http://localhost:55424           | Test inbox             |

## Branches

- `dev` is for building and testing. Push new work here.
- `main` is production. It only changes through a pull request from `dev`, once the checks pass.

## Deployments

Each push to `dev` or `main` runs the checks, copies that branch's GitHub environment secrets to Vercel, then deploys.
`dev` uses the `preview` environment and its own Supabase project. `main` uses `production` and a separate one, so test
data never reaches production. Automated tests use the local database (`npx supabase start`).

Change settings in GitHub, not Vercel, then re-run the latest workflow. Deleting a secret in GitHub does not delete it
from Vercel. Each deploy first applies new migrations to that branch's database, using `SUPABASE_DB_URL`. Without that secret it only checks that every table exists. If one fails, the deploy
stops. The old version runs until the deploy ends, so a migration must not break it.

New setting? Add its name to `.env.example` and the "Copy settings to Vercel" step, and its value to both GitHub
environments. The deploy stops with an error if one is missing.

## Checks

| Command            | Purpose                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| `npm run check`    | Formatting, lint, types, unit tests and production build                   |
| `npm run test:e2e` | Browser and accessibility tests in Chrome. Start Supabase and build first. |
| `npm run db:test`  | Database permission tests                                                  |
| `npm run db:types` | Regenerate database types after a migration                                |
