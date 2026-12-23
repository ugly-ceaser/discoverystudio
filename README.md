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

Each push runs the checks. A push to `main` then copies the GitHub `production` secrets to Vercel and deploys.
Change settings in GitHub, not Vercel, then re-run the latest workflow. Deleting a secret in GitHub does not delete it
from Vercel.

`dev` is not deployed: it uses the local Supabase database (`npx supabase start`) and never the production one.

New setting? Add its name to `.env.example` and the "Copy settings to Vercel" step, and its value to both GitHub
environments. The deploy stops with an error if one is missing.

## Checks

| Command            | Purpose                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| `npm run check`    | Formatting, lint, types, unit tests and production build                   |
| `npm run test:e2e` | Browser and accessibility tests in Chrome. Start Supabase and build first. |
| `npm run db:test`  | Database permission tests                                                  |
| `npm run db:types` | Regenerate database types after a migration                                |
