# Imora

Room photo → AI design variants → catalog materials → price compare → store order.

This folder is the **MVP monorepo** from `docs/IMORA_TZ.md`. It is isolated from the existing ERP `frontend/` and `backend/` apps at the repository root.

## Packages

| Path                     | Owner                            | Role                                        |
| ------------------------ | -------------------------------- | ------------------------------------------- |
| `contracts/`             | module owners, Tech Lead reviews | OpenAPI contracts — write these before code |
| `packages/shared-types/` | Tech Lead                        | Types generated from contracts              |
| `backend/src/core/`      | Jo'shqin                         | Users, OTP+JWT auth, roles, addresses       |
| `backend/src/catalog/`   | Abdumalik Najot                  | Stores, categories, products, prices        |
| `backend/src/orders/`    | Shohjahon NT                     | Cart, orders, price compare                 |
| `backend/src/design/`    | Abdunazar                        | Image upload, AI queue, variants, tags      |
| `backend/src/common/`    | Tech Lead only                   | Filters, logger, request id                 |
| `web-user/`              | Sarvarbek Sodiqov                | Customer app                                |
| `web-store/`             | Otabek                           | Store dashboard                             |
| `bot-store/`             | Otabek                           | Telegram bot for stores                     |

## Quick start

```bash
cd imora
pnpm install
docker compose up -d
cp .env.example .env
pnpm --filter @imora/shared-types build
pnpm --filter @imora/backend dev
```

Frontend can start against Prism mocks before the API exists:

```bash
pnpm mock:catalog
```

## Rules

- TypeORM `synchronize` is **never** enabled. Use migrations.
- Cross-module relations use **IDs**, not entity imports (except Core `User`, read-only).
- Shared files (`app.module.ts`, `common/**`, root configs) change only with Tech Lead approval.
- Branch names: `feat/catalog-…`, `feat/orders-…`, `feat/design-…`.
