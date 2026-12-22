# Solana Machinery Rentals & License Center

Production-grade full-stack **Next.js (App Router)** back-office system for heavy-machinery operator trainee registration, installment payment verification, and COC examination readiness (Bole Sub-City, Addis Ababa · `ETB` · `Africa/Addis_Ababa`).

## Architecture

- **Clean Architecture** under `src/`:
  - `src/domain/` — pure entities, `DomainError` hierarchy, `AccessPolicy` RBAC matrix, async repository ports.
  - `src/application/` — 15+ async use cases, Zod `.strict()` schemas, inferred DTOs.
  - `src/infrastructure/` — PostgreSQL/Prisma repositories, `PrismaTransactionManager`, Argon2id password hashing, DB-backed opaque sessions, `rate-limiter-flexible`, `StorageProvider` (`LocalDiskProvider` / `S3Provider`) with `file-type` + `sharp`.
  - `src/server/` — `getSession`, `requireUser`, `requireCapability`, and Server Actions.
  - `src/app/` — App Router pages, Route Handlers (`/api/v1/**`, `/api/health`), and Edge middleware.

## Local Setup

1. Copy `.env.example` to `.env` and review values.
2. Install dependencies:
   ```bash
   npm ci
   ```
3. Start PostgreSQL 16 + Adminer:
   ```bash
   npm run db:up
   ```
4. Apply database migrations:
   ```bash
   npm run db:migrate
   ```
5. Bootstrap the single Super Administrator (one-time):
   ```bash
   BOOTSTRAP_SUPER_ADMIN_USERNAME=superadmin \
   BOOTSTRAP_SUPER_ADMIN_EMAIL=admin@solana.local \
   BOOTSTRAP_SUPER_ADMIN_FULL_NAME="Super Administrator" \
   BOOTSTRAP_SUPER_ADMIN_PASSWORD="YourStrongPassword123!" \
   npm run bootstrap:super-admin
   ```
6. Start the development server:
   ```bash
   npm run dev
   ```

## Verification & Testing

- `npm run typecheck` — TypeScript strict check
- `npm run lint` — ESLint
- `npm run test:unit` — Vitest unit tests
- `npm run test:integration` — Vitest integration tests against `solana_machinery_test`
- `npm run verify` — runs all four checks above
- `npm run build` — production Next.js build

## Backup & Restore Runbook

- **Backup:**
  ```bash
  docker compose exec -T postgres pg_dump -U solana -Fc solana_machinery > backup_$(date +%F).dump
  ```
- **Restore:**
  ```bash
  docker compose exec -T postgres pg_restore -U solana -d solana_machinery --clean --if-exists < backup_YYYY-MM-DD.dump
  ```
