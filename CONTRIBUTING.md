# Contributing

## Branches

| Prefix      | Use for                               |
| ----------- | ------------------------------------- |
| `feat/`     | New features                          |
| `fix/`      | Bug fixes                             |
| `refactor/` | Code changes with no behaviour change |
| `chore/`    | Tooling, dependencies, config         |
| `ci/`       | CI/CD changes                         |
| `docs/`     | Documentation only                    |

Branch from the latest `main`, keep the branch focused on one thing, and open a PR when it is ready.

## Commit messages

Format: `type(scope): description`, for example:

```
feat(produk): add product list with search and pagination
fix(stok): prevent double stock deduction on shipping
chore(deps): bump prisma to 7.2
```

Allowed types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `style`, `chore`, `ci`, `build`, `revert`.

## Before opening a PR

```bash
npm run check
```

This runs exactly what CI runs. Fill in the PR template, including how to test the change.

## Code conventions

- All UI text in **Bahasa Indonesia**; code, comments and commits in English.
- Server Components by default; `'use client'` only for interactive parts.
- Mutations go through server actions with input validation and a permission check on the server.
- Lists use server-side search, filtering and pagination via URL query params.
- No mock data or demo fallbacks: show an empty state or an error state.
- Money and quantities use `Decimal`, never `Float`.
- Business logic (tax, aging, stock movements, numbering) gets unit tests.

## Database changes

- Change `prisma/schema.prisma`, then run `npm run db:migrate -- --name <change>` against staging.
- **New table?** Add `ALTER TABLE "<table>" ENABLE ROW LEVEL SECURITY;` to the end of its migration. CI fails without it.
- Commit the generated migration together with the schema change. Never edit a migration that is already on `main`; add a new one.
- Never edit the database by hand in the Supabase SQL Editor.
- Money is `Decimal(15,2)`, quantities `Decimal(15,3)`. Calculate with `decimal.js` (see `lib/tax.ts`), never with JS numbers.
- Stock only changes together with a `StockMovement` row in the same transaction. The unique `(referenceType, referenceItemId)` stops a document line from moving stock twice.
- Document numbers come from `nextDocumentNumber()` in `lib/document-number.ts`, inside the same transaction.
