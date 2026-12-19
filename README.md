# Kemasin — Sistem Manajemen Distributor Plastik

Web app for a plastics distributor in Indonesia: products, multi-warehouse stock, preorders, sales, purchasing, deliveries, invoices, payments, receivables, returns and reports.

## Tech stack

| Layer     | Technology                                                 |
| --------- | ---------------------------------------------------------- |
| Framework | Next.js 16 (App Router)                                    |
| Language  | TypeScript (strict)                                        |
| Styling   | Tailwind CSS 4 + design system in `app/globals.css`        |
| Database  | Supabase (PostgreSQL)                                      |
| ORM       | Prisma 7 + `@prisma/adapter-pg`                            |
| Auth      | Supabase Auth (`@supabase/ssr`)                            |
| Testing   | Vitest + Testing Library (unit), Playwright (e2e, planned) |
| CI/CD     | GitHub Actions + Vercel                                    |

## Getting started

Requirements: Node.js 22 (see `.nvmrc`) and npm.

```bash
npm install          # also installs the git hooks (husky)
cp .env.example .env # fill in the Supabase values
npm run dev
```

Open http://localhost:3000.

## Scripts

| Script                 | What it does                                                |
| ---------------------- | ----------------------------------------------------------- |
| `npm run dev`          | Start the dev server                                        |
| `npm run build`        | Production build                                            |
| `npm run lint`         | ESLint                                                      |
| `npm run typecheck`    | `tsc --noEmit`                                              |
| `npm run format`       | Format all files with Prettier                              |
| `npm run format:check` | Check formatting without writing                            |
| `npm run test`         | Run unit tests once                                         |
| `npm run test:watch`   | Run unit tests in watch mode                                |
| `npm run test:e2e`     | Playwright end-to-end tests against staging (needs `.env`)  |
| `npm run check`        | Everything CI runs: lint, format, typecheck, test, build    |
| `npm run db:migrate`   | Create and apply a migration after editing the schema (dev) |
| `npm run db:deploy`    | Apply pending migrations (staging / production)             |
| `npm run db:seed`      | Fill a dev/staging database (needs `ALLOW_SEED=true`)       |
| `npm run db:studio`    | Browse the database in Prisma Studio                        |

## Database

- Schema: `prisma/schema.prisma`. Migrations: `prisma/migrations/`. The client is generated into `generated/` (git-ignored) on `npm install`.
- Two Supabase projects: **staging** (local dev + Vercel previews) and **production**.
- Row Level Security is enabled on every table with no policies, so Supabase's public API can't touch the data. The app only reaches the database through Prisma on the server. CI fails if a table is missing RLS (`scripts/check-rls.sql`).
- First-time setup against staging:

```bash
npm run db:deploy
# PowerShell: $env:ALLOW_SEED="true"; npm run db:seed
ALLOW_SEED=true npm run db:seed
```

Seeded staff log in as `<role>@sjp.test` (`owner@`, `admin@`, `gudang@`, `sales1@`, `sales2@`, `finance@`, `purchasing@`, `driver1@`, `driver2@`) with `SEED_STAFF_PASSWORD`.

## Workflow

- `main` is protected. Work happens on short-lived branches (`feat/produk-list`, `fix/stok-adjust`, `chore/ci`) and lands through a pull request.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) and are checked by commitlint.
- A pre-commit hook runs ESLint and Prettier on staged files.
- CI (`.github/workflows/ci.yml`) must pass before merging.
- Vercel deploys a preview for every PR and production from `main`.
- Migrations reach production through `.github/workflows/migrate.yml` after merging to `main`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for details.
