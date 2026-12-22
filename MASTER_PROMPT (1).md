# MASTER BUILD PROMPT — Solana Machinery Rentals & License Center

**Target:** Production-grade full-stack **Next.js 15 (App Router)** application with a real PostgreSQL backend, real authentication, real role-based access control, real file storage, and a polished operator UI.

**Source:** `solana-machinery-main.zip` — a React 19 + Vite prototype generated in Google AI Studio. It contains a well-structured Clean Architecture domain layer that **must be preserved**, and a fake/insecure backend that **must be replaced**.

**Audience:** An autonomous coding agent (Antigravity Agent Mode) operating on an already-initialised Next.js workspace.

---

## 0. HOW TO USE THIS DOCUMENT

You are the implementing engineer. This document is your specification, not a suggestion list.

**Rules of engagement:**

1. Read this entire document before writing code.
2. Unzip the source project into a **reference-only** folder (e.g. `/_legacy/`) at the repo root. Never import from it at runtime. Add `/_legacy/` to `.gitignore` and `tsconfig.json` `exclude`. Delete it at the end of Phase 9.
3. Work **phase by phase** (Section 17). Do not start a phase until the previous phase's verification gate passes.
4. After each phase, run the gate commands and report: files created, files changed, gate output, deviations.
5. **Never invent business rules.** Every rule you need is in Section 7, derived from the source code. If a case is not covered there, stop and ask.
6. **Never weaken a security control to make a test pass.** Fix the test or fix the code.
7. `any`, `@ts-ignore`, `eslint-disable`, and skipped tests are forbidden in committed code. `tsc --noEmit` must be clean with `strict: true`.
8. Every mutation goes through a service function that: authorises → validates → executes in a DB transaction → writes an audit log → returns a typed result.
9. If something in this spec conflicts with the legacy code, **this spec wins**, except for the business rules in Section 7, which are authoritative and come from the legacy code.

---

## 1. WHAT THE SYSTEM IS

Solana Machinery Rentals & License Center is a training-centre back-office system for Ethiopia (Bole Sub-City, Addis Ababa). It manages heavy-machinery operator trainees from registration through payment collection to COC (Certificate of Competence) examination readiness.

**Domain narrative:**

- A **trainee (Student)** registers for a machinery operator program with a total course fee in **ETB**.
- Trainees pay in **installments** via cash, Telebirr (mobile wallet), or Ethiopian banks (CBE, Awash, Dashen, generic bank transfer).
- Any admin can **record** a payment. Every recorded payment lands in `PENDING` state and **does not reduce the trainee's balance**.
- Only the **Super Admin** can **verify** or **reject** a payment. Verification is what moves money in the ledger.
- Once a trainee is financially and academically ready, the **Super Admin** moves them to `COC_READY`.
- The Super Admin exports an official **COC candidate roster PDF** for the government examination body.
- After examination, the Super Admin **purges** completed candidates from the active roster — but their **payment history is retained forever** for financial audit.
- Every state change is written to an **immutable audit log**.

**Operating context:** Currency `ETB`, timezone `Africa/Addis_Ababa` (UTC+3), locale `en-ET` formatting with Ethiopian phone formats (`+251 9XXXXXXXX` / `09XXXXXXXX`). Low-bandwidth conditions are common — the UI must stay usable on slow 3G and must not depend on heavy image assets (the prototype deliberately uses inline SVG machinery illustrations; keep that approach).

---

## 2. WHAT YOU ARE KEEPING, REPLACING, AND ADDING

### 2.1 KEEP (port with minimal change)

| Source path | Destination | Notes |
|---|---|---|
| `src/domain/entities/*.ts` | `src/domain/entities/` | Strip `.ts` from import specifiers. Keep as pure types + pure functions. |
| `src/domain/errors/DomainError.ts` | `src/domain/errors/` | Keep hierarchy and codes verbatim. |
| `src/domain/policies/AccessPolicy.ts` | `src/domain/policies/` | Keep capability list and matrix verbatim. Extend per Section 6. |
| `src/domain/repositories/index.ts` | `src/domain/ports/` | Convert all methods to `Promise`-returning (async). |
| `src/application/use-cases/**` | `src/application/use-cases/` | Keep class names, constructor-injection style, validation order, and **exact error messages**. Make `execute` async. |
| `src/application/dtos/index.ts` | `src/application/dtos/` | Keep shapes; Zod schemas in Section 11 become the source of truth and these types get inferred from them. |
| `src/presentation/http/errorMapper.ts` | `src/lib/http/error-mapper.ts` | Adapt `Response` → `NextResponse`. Keep the status mapping table exactly. |
| `prisma/schema.prisma` | `prisma/schema.prisma` | Already correct for the core 5 models. Extend per Section 4. |
| `src/components/*.tsx` (all 15) | `src/components/**` | Port per the migration table in Section 13.4. Keep visual design, keep Tailwind classes, keep print CSS behaviour. |
| `src/components/MachineryVectors.tsx` | `src/components/brand/machinery-vectors.tsx` | Inline SVG illustrations — no raster assets. Keep as-is. |
| `src/utils/pdfGenerator.ts` | `src/lib/export/coc-roster-pdf.ts` | Client-side jsPDF. Keep. |
| `src/utils/financialPdfGenerator.ts` | `src/lib/export/financial-pdf.ts` | Keep. |
| `src/utils/csvExporter.ts` | `src/lib/export/csv.ts` | **Keep the CSV formula-injection guard** (`/^[=+\-@\t\r]/`) and the UTF-8 BOM. |
| `src/index.css` | `src/app/globals.css` | Keep `@layer base`, `.card-minimal`, `.machinery-border`, and the entire `@media print` block. |
| `src/components/ErrorBoundary.tsx` | `src/components/error-boundary.tsx` | Keep as a client component; also add App Router `error.tsx` files. |

### 2.2 REPLACE ENTIRELY (these are prototype scaffolding, not features)

| Source | Why it dies | Replacement |
|---|---|---|
| `server.ts` | Express + Vite middleware hybrid; auth reads `x-user-id` / `x-user-role` headers — **anyone can become Super Admin by sending a header** | Next.js App Router: Route Handlers + Server Actions |
| `src/presentation/http/createApiRouter.ts` | `resolveActorOrFallback()` silently falls back to `allUsers[1]` when there is no session — **unauthenticated writes execute as a real admin**. `POST /students`, `POST /payments`, `PATCH /students/:id` have no auth middleware at all. `GET /students`, `/payments`, `/stats` are fully public. | Section 12 API surface, every route authenticated |
| `src/infrastructure/persistence/StorageContext.ts` | Entire database is a `localStorage` JSON blob under key `solana_machinery_db_v3`, loaded in the browser | PostgreSQL via Prisma |
| `src/infrastructure/persistence/Local*Repository.ts` (5 files) | In-memory array adapters over `localStorage` | `src/infrastructure/prisma/*Repository.ts` implementing the same ports, async |
| `src/infrastructure/di/container.ts` | Module-level singleton container constructed at import time in the browser | Per-request container factory, server-only (Section 10) |
| `src/presentation/hooks/useSolanaApplication.ts` | **The frontend never calls the API.** It executes use cases directly in the browser against `localStorage`. This is the single biggest change in the project. | Server Components for reads + Server Actions for writes (Section 13) |
| `src/data/seedData.ts` | Hardcoded demo users with a fake bcrypt hash, demo students/payments | `prisma/seed.ts` (dev-only demo data) + `scripts/bootstrap-super-admin.ts` (production, one-time) |
| `seed.ts` (root) | Prototype seeding script | Replaced as above |
| Sidebar "operator switcher" dropdown (`onSelectUser`) | Lets anyone impersonate any user with one click | Real login page + real session + logout. **Remove this control entirely.** |
| `POST /api/v1/admin/reset-seed` | Wipes the database from the UI | Dev-only, guarded by `NODE_ENV !== 'production'` **and** Super Admin **and** a typed confirmation phrase. Never reachable in production. |
| `@google/genai` dependency | Unused AI Studio artifact | Remove. Remove `metadata.json` and `GEMINI_API_KEY` too. |

### 2.3 ADD (does not exist in the source at all)

1. **Real authentication** — password hashing, login, logout, session cookie, session revocation, failed-login lockout, forced password change on first login.
2. **Sub-admin management** — the source has only `GET /admin/sub-admins`. You must build full lifecycle: create, deactivate/reactivate, reset password, delete. Super Admin only.
3. **Transactional sequence allocation** — the source increments in-memory counters with no locking (race → duplicate student IDs/receipt numbers).
4. **Real file uploads for payment proofs** — the source fabricates proof metadata (`fileSize: 320000`, `fileType: 'image/png'` hardcoded) and stores base64 data URLs in `localStorage`.
5. **Zod validation at every boundary.**
6. **Decimal-safe money arithmetic.**
7. **Rate limiting** on login and on write endpoints.
8. **Security headers, CSRF protection on Route Handlers, origin checks.**
9. **Structured logging + request IDs + error reporting hook.**
10. **Pagination, server-side filtering, and server-side search** (the source loads every student and every payment into the browser and filters client-side — it will not survive 5,000 trainees).
11. **A full test suite** — the source has zero tests. See `BACKEND_TEST_CASES.md` and `FRONTEND_TEST_CASES.md`.
12. **Health check, migrations, CI, Docker Compose for local Postgres.**

---

## 3. TARGET STACK (exact, do not substitute)

```
Runtime          Node.js 22 LTS
Framework        Next.js 15.x (App Router, TypeScript, strict)
Language         TypeScript 5.7+ (strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes)
UI               React 19
Styling          Tailwind CSS v4 (@import "tailwindcss" — CSS-first config, no tailwind.config.js)
Icons            lucide-react
Charts           recharts
Animation        motion  (keep; use sparingly — respect prefers-reduced-motion)
Forms            react-hook-form + @hookform/resolvers + zod
Validation       zod ^3.24  (single source of truth for all input schemas)
Money            decimal.js-light  (NEVER raw float arithmetic on currency)
DB               PostgreSQL 16
ORM              Prisma 6.x (prisma + @prisma/client)
Password hash    @node-rs/argon2  (preferred) or bcryptjs (fallback)
Sessions         Opaque token in httpOnly cookie + `sessions` table  (see Section 5)
Tokens/crypto    node:crypto (randomBytes, timingSafeEqual) — no custom crypto
Rate limit       rate-limiter-flexible (Postgres or in-memory store)
File upload      Next Route Handler + file-type (magic-byte sniffing) + sharp (image normalise/strip EXIF)
Storage          StorageProvider abstraction: LocalDiskProvider (dev/VPS) + S3Provider (@aws-sdk/client-s3)
PDF              jspdf (client-side, already in use)
Toasts           sonner
Tables           @tanstack/react-table (for the student/payment grids)
Dates            date-fns + date-fns-tz  (Africa/Addis_Ababa)
Logging          pino + pino-pretty (dev)
Env validation   zod schema in src/env.ts, validated at boot — app refuses to start on bad config
Unit/integration Vitest + @vitest/coverage-v8
API testing      Vitest + node-mocks-http or direct service invocation against a test DB
E2E              Playwright
Lint/format      ESLint 9 (flat config, next/core-web-vitals, @typescript-eslint strict) + Prettier
Git hooks        husky + lint-staged
```

**Explicitly rejected and why — do not use these:**

- `next-auth` / Auth.js v5 — its Credentials provider forces the JWT session strategy, which cannot instantly revoke a session. This system *requires* instant revocation: when the Super Admin deactivates a sub-admin, that sub-admin must lose access on their very next request. Use the DB-backed session design in Section 5.
- Any client-side data store as source of truth (Redux/Zustand holding students/payments). Server is the source of truth.
- `localStorage` for anything but UI preferences (collapsed sidebar, table density).
- Float arithmetic on money.

---

## 4. DATABASE SCHEMA (final, authoritative)

The source `prisma/schema.prisma` is already correct for `User`, `Student`, `Payment`, `PaymentProof`, `AuditLog`. **Keep those models, their `@@map` names, their enums, and their indexes exactly.** Add the models below and the listed modifications.

### 4.1 Modifications to existing models

**`User`** — add:
```prisma
  mustChangePassword  Boolean   @default(false) @map("must_change_password")
  lastLoginAt         DateTime? @map("last_login_at") @db.Timestamptz
  failedLoginCount    Int       @default(0) @map("failed_login_count")
  lockedUntil         DateTime? @map("locked_until") @db.Timestamptz
  createdByUserId     String?   @map("created_by_user_id") @db.Uuid
  deactivatedAt       DateTime? @map("deactivated_at") @db.Timestamptz

  createdByUser       User?     @relation("UserCreatedBy", fields: [createdByUserId], references: [id], onDelete: SetNull)
  createdUsers        User[]    @relation("UserCreatedBy")
  sessions            Session[]
```

**`Student`** — add, because the legacy domain type carries `totalFee` but the Prisma model does not (a real bug in the source; the schema cannot store the course fee):
```prisma
  totalFee            Decimal   @map("total_fee") @db.Decimal(12, 2)
  remainingBalance    Decimal   @default(0.00) @map("remaining_balance") @db.Decimal(12, 2)
```
Also add `@@index([registeredAt])` and `@@index([machineryCategory])`.

**`Payment`** — add, to support the purge-but-retain-history rule:
```prisma
  studentStatusAtDeletion  String?  @map("student_status_at_deletion") @db.VarChar(30)
  studentSnapshot          Json?    @map("student_snapshot")
```
`studentSnapshot` stores `{ studentId, studentCode, fullName, machineryCategory, licenseType, program }` so a purged trainee's receipts and financial reports still render their name and category. Also change the `student` relation to `onDelete: SetNull` and make `studentId` nullable — **a purged student must not cascade-delete their payments.** This is a correctness fix: the source schema has `onDelete: Cascade`, which would destroy the financial history the purge use case is explicitly written to preserve.

```prisma
  studentId  String?  @map("student_id") @db.Uuid
  student    Student? @relation(fields: [studentId], references: [id], onDelete: SetNull)
```

**`PaymentProof`** — add:
```prisma
  storageKey   String   @map("storage_key") @db.VarChar(500)
  checksumSha256 String @map("checksum_sha256") @db.VarChar(64)
  uploadedBy   String   @map("uploaded_by") @db.Uuid
  uploader     User     @relation("ProofUploadedBy", fields: [uploadedBy], references: [id])
```
(add the inverse `uploadedProofs PaymentProof[] @relation("ProofUploadedBy")` on `User`). Remove any assumption of a public `filePath` URL — proofs are served only through an authorised route handler.

**`AuditLog`** — add:
```prisma
  userAgent    String?  @map("user_agent") @db.VarChar(255)
  requestId    String?  @map("request_id") @db.VarChar(64)
  actorName    String?  @map("actor_name") @db.VarChar(100)

  @@index([createdAt])
  @@index([actionType])
  @@index([entityAffected, entityId])
```
`actorName` is denormalised on purpose: the audit trail must remain readable after a user row is removed.

### 4.2 New models

```prisma
model Session {
  id           String   @id @default(uuid()) @db.Uuid
  tokenHash    String   @unique @map("token_hash") @db.VarChar(64)
  userId       String   @map("user_id") @db.Uuid
  ipAddress    String?  @map("ip_address") @db.VarChar(45)
  userAgent    String?  @map("user_agent") @db.VarChar(255)
  createdAt    DateTime @default(now()) @map("created_at") @db.Timestamptz
  lastSeenAt   DateTime @default(now()) @map("last_seen_at") @db.Timestamptz
  expiresAt    DateTime @map("expires_at") @db.Timestamptz
  revokedAt    DateTime? @map("revoked_at") @db.Timestamptz

  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([expiresAt])
  @@map("sessions")
}

model Sequence {
  name       String   @id @db.VarChar(50)   // 'STUDENT' | 'PAYMENT' | 'RECEIPT'
  year       Int
  current    Int      @default(0)
  updatedAt  DateTime @updatedAt @map("updated_at") @db.Timestamptz

  @@unique([name, year])
  @@map("sequences")
}

model SystemSetting {
  key        String   @id @db.VarChar(100)
  value      Json
  updatedAt  DateTime @updatedAt @map("updated_at") @db.Timestamptz
  updatedBy  String?  @map("updated_by") @db.Uuid

  @@map("system_settings")
}
```

### 4.3 Hard database constraints (raw SQL in a migration)

These invariants must be enforced by Postgres, not only by application code. Add a migration containing:

```sql
-- Exactly one SUPER_ADMIN may exist, ever.
CREATE UNIQUE INDEX one_super_admin_only
  ON users ((role::text)) WHERE role = 'SUPER_ADMIN';

-- Money is never negative.
ALTER TABLE students ADD CONSTRAINT students_total_fee_positive CHECK (total_fee > 0);
ALTER TABLE students ADD CONSTRAINT students_balance_non_negative CHECK (remaining_balance >= 0);
ALTER TABLE payments ADD CONSTRAINT payments_paid_amount_positive CHECK (paid_amount > 0);
ALTER TABLE payments ADD CONSTRAINT payments_remaining_non_negative CHECK (remaining_balance >= 0);

-- A rejected payment must carry a reason; a verified payment must not.
ALTER TABLE payments ADD CONSTRAINT payments_rejection_reason_required
  CHECK (verification_status <> 'REJECTED' OR (rejection_reason IS NOT NULL AND length(trim(rejection_reason)) > 0));

-- A verified or rejected payment must record who decided and when.
ALTER TABLE payments ADD CONSTRAINT payments_decision_attribution
  CHECK (verification_status = 'PENDING' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL));

-- COC_READY students must have a transition timestamp.
ALTER TABLE students ADD CONSTRAINT students_coc_transition_required
  CHECK (status <> 'COC_READY' OR coc_transition_at IS NOT NULL);

-- Audit log is append-only.
CREATE RULE audit_logs_no_update AS ON UPDATE TO audit_logs DO INSTEAD NOTHING;
CREATE RULE audit_logs_no_delete AS ON DELETE TO audit_logs DO INSTEAD NOTHING;

-- Case-insensitive uniqueness for usernames and emails.
CREATE UNIQUE INDEX users_username_lower_key ON users (lower(username));
CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email));
```

### 4.4 Migration policy

- Use `prisma migrate dev` locally, `prisma migrate deploy` in CI/production. **Never `prisma db push` on an environment with data.**
- Every migration is committed. No schema drift.
- Seeding demo data (`prisma/seed.ts`) must be guarded: it refuses to run when `NODE_ENV === 'production'`.

---

## 5. AUTHENTICATION

### 5.1 Super Admin bootstrap — created once, never through the UI

Write `scripts/bootstrap-super-admin.ts`, runnable as `npm run bootstrap:super-admin`.

Behaviour:
1. Reads `BOOTSTRAP_SUPER_ADMIN_USERNAME`, `..._EMAIL`, `..._FULL_NAME`, `..._PASSWORD` from the environment. If any is missing, print the required variables and exit non-zero.
2. In an interactive TTY with no `..._PASSWORD`, prompt for the password twice with echo off.
3. **If a user with role `SUPER_ADMIN` already exists, abort with exit code 1 and the message:** `A Super Administrator already exists. Bootstrap can only run once. Use the application to manage accounts.`
4. Validate the password against the policy in 5.3.
5. Create the user with `role: 'SUPER_ADMIN'`, `isActive: true`, `mustChangePassword: true`.
6. Write an `AuditLog` row: `actionType: 'BOOTSTRAP_SUPER_ADMIN'`, `entityAffected: 'USERS'`, `userId: null`, `actorName: 'SYSTEM_BOOTSTRAP'`.
7. Print the username and a reminder that the password must be changed at first login. **Never print the password.**

There is no self-registration, no password-reset-by-email, and no UI path that can create a `SUPER_ADMIN`. The unique index in 4.3 is the backstop.

### 5.2 Sub-admin lifecycle — Super Admin only

| Action | Who | Rules |
|---|---|---|
| Create sub-admin | SUPER_ADMIN | Generates a temporary password (24+ chars, cryptographically random), displayed **once** in a modal with a copy button and never retrievable again. Sets `mustChangePassword: true`, `role: 'SUB_ADMIN'`, `createdByUserId: actor.id`. Enforces `MAX_SUB_ADMINS` (default **2**, configurable by env — see Section 16); exceeding it raises `ConflictError: Sub-admin limit of N reached. Deactivate an existing sub-admin first.` |
| Deactivate | SUPER_ADMIN | Sets `isActive: false`, `deactivatedAt: now`, and **revokes every active session for that user in the same transaction**. The user is logged out on their next request. |
| Reactivate | SUPER_ADMIN | Sets `isActive: true`, `deactivatedAt: null`, resets `failedLoginCount` and `lockedUntil`. |
| Reset password | SUPER_ADMIN | New temporary password shown once, `mustChangePassword: true`, all that user's sessions revoked. |
| Delete | SUPER_ADMIN | **Soft delete only if the user has recorded any payment or created any student** (foreign keys must hold, and the audit trail must stay intact). Otherwise hard delete is permitted. Either way, revoke sessions and write an audit log. Prefer deactivation; surface delete as a destructive secondary action behind a typed-confirmation dialog. |
| Change own password | Any authenticated user | Requires the current password. Revokes all *other* sessions of that user, keeps the current one. Clears `mustChangePassword`. |

The Super Admin may never deactivate, delete, or demote themselves. Attempting it raises `ValidationError: The Super Administrator account cannot be deactivated or removed.`

### 5.3 Password policy

- Minimum 12 characters, maximum 128.
- Must contain at least three of: lowercase, uppercase, digit, symbol.
- Rejected if it appears in a bundled list of the 10,000 most common passwords, or if it contains the username or the centre name.
- Hashed with Argon2id (`memoryCost: 19456, timeCost: 2, parallelism: 1`) or bcrypt cost 12 if Argon2 is unavailable.
- Compare with the library's `verify`, never with `===`.
- Never logged, never returned in any API response, never included in an audit payload. `passwordHash` must be excluded from every DTO — enforce this with a `toPublicUser()` mapper used at every boundary, and add a test that asserts no API response body ever contains the substring `passwordHash` or `$argon2` / `$2b$`.

### 5.4 Session design

- On successful login: generate 32 random bytes → base64url → the **session token**. Store only `sha256(token)` in `sessions.tokenHash`. Set the cookie:
  `name: "solana_session"`, `httpOnly: true`, `secure: true` (production), `sameSite: "lax"`, `path: "/"`, `maxAge: SESSION_TTL_HOURS` (default 12).
- Idle timeout: 2 hours of inactivity (`lastSeenAt`). Absolute timeout: 12 hours. Update `lastSeenAt` at most once per minute per session to avoid a write on every request.
- `getSession()` — a server-only, per-request-cached function (`React.cache`) that: reads the cookie → hashes it → looks up the session joined to the user → rejects if missing, expired, revoked, or `user.isActive === false` → returns `{ user: PublicUser, sessionId }` or `null`.
- Logout revokes the current session row (`revokedAt`) and clears the cookie.
- `POST /api/v1/auth/logout-all` revokes every session of the current user.
- A nightly job (or a lazy sweep on login) deletes sessions expired more than 30 days ago.

### 5.5 Login hardening

- Rate limit by IP: 10 attempts / 15 min. Rate limit by username: 5 attempts / 15 min.
- After 5 consecutive failures for a username, set `lockedUntil = now + 15 min`. Reset `failedLoginCount` on success.
- The login response is **identical** for "unknown username", "wrong password", and "inactive account": HTTP 401, body `{ "error": "Invalid username or password.", "code": "AUTH_INVALID_CREDENTIALS" }`. Do not leak which. Keep the timing constant by always running a password verification (against a dummy hash when the user does not exist).
- A locked account returns 429 with `Retry-After` and `{ "error": "Too many failed attempts. Try again in N minutes.", "code": "AUTH_LOCKED" }`.
- Log every attempt (success and failure) to `AuditLog`: `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGIN_BLOCKED`, with IP and user-agent. Never log the attempted password.
- If `mustChangePassword` is true, the session is created but **every route except `/change-password` and `/api/v1/auth/*` redirects to `/change-password`**. Enforce this in middleware *and* in `requireUser()`.

### 5.6 Middleware

`src/middleware.ts` does only cheap work (no DB, no Prisma — it runs on the Edge runtime):
- Attach/propagate an `x-request-id`.
- If the session cookie is absent and the path is not public (`/login`, `/api/v1/auth/login`, `/api/health`, static assets), redirect to `/login?next=<path>`.
- Apply security headers (Section 15.2).

**Real authorisation never happens in middleware.** Cookie presence is not authentication. Every page, Server Action, and Route Handler independently calls `requireUser()` / `requireCapability()`.

---

## 6. ROLE-BASED ACCESS CONTROL

### 6.1 Roles

- `SUPER_ADMIN` — exactly one. Full control: verification authority, lifecycle authority, user management, audit visibility, exports, purge.
- `SUB_ADMIN` — up to `MAX_SUB_ADMINS` (default 2). Front-desk operator: registers trainees, edits trainee contact details, records payments, uploads proofs, prints individual receipts. **No financial authority, no lifecycle authority, no user management, no audit access.**

### 6.2 Capability matrix (authoritative — port verbatim from `AccessPolicy.ts`, then add the new rows)

| Capability | SUPER_ADMIN | SUB_ADMIN |
|---|:--:|:--:|
| `AUTH_SELF` | ✅ | ✅ |
| `REGISTER_STUDENT` | ✅ | ✅ |
| `EDIT_STUDENT_INFO` | ✅ | ✅ |
| `RECORD_PAYMENT_PENDING` | ✅ | ✅ |
| `UPLOAD_PAYMENT_PROOF` | ✅ | ✅ |
| `PRINT_INDIVIDUAL_RECEIPT` | ✅ | ✅ |
| `VIEW_OWN_RECORDED_PAYMENTS` *(new)* | ✅ | ✅ |
| `VIEW_FINANCIAL_SUMMARY` *(new)* | ✅ | ❌ |
| `VERIFY_PAYMENT` | ✅ | ❌ |
| `REJECT_PAYMENT` | ✅ | ❌ |
| `MOVE_STUDENT_TO_COC` | ✅ | ❌ |
| `REVERT_STUDENT_TO_ACTIVE` | ✅ | ❌ |
| `DOWNLOAD_COC_PDF_LIST` | ✅ | ❌ |
| `EXPORT_FINANCIAL_REPORT` *(new)* | ✅ | ❌ |
| `DELETE_CLEARED_COC_STUDENT` | ✅ | ❌ |
| `MANAGE_SUB_ADMINS` | ✅ | ❌ |
| `CONFIGURE_SYSTEM` | ✅ | ❌ |
| `VIEW_AUDIT_LOGS` | ✅ | ❌ |
| `SYSTEM_BACKUP` | ✅ | ❌ |
| `VIEW_PAYMENT_PROOF` *(new)* | ✅ | ✅ (only proofs on payments they recorded) |

### 6.3 Four enforcement layers — all four are mandatory

1. **Domain** — `assertPermission(user, capability)` / `assertSuperAdmin(user)` inside every use case, exactly as the source does. This is the layer that must never be bypassed.
2. **Transport** — `requireCapability(cap)` guard at the top of every Server Action and Route Handler, before reading the body.
3. **Data** — queries are scoped by role. A `SUB_ADMIN` calling the payments list gets only payments where `recordedBy = actor.id` unless the view is explicitly shared. Never fetch everything and filter in the client.
4. **UI** — a `<Can capability="VERIFY_PAYMENT">` component and a `useCan()` hook hide or disable controls the role cannot use. **UI hiding is cosmetic only; it is never the security boundary.** Every hidden control must also be rejected server-side, and there must be a test proving it.

### 6.4 Behaviour when a sub-admin hits a restricted area

The source shows an in-page "Switch to Super Admin" button (`onSwitchToSuperAdmin`) — **delete it.** Replace with a professional restricted-access panel: a lock icon, the heading *Restricted — Super Administrator only*, one sentence naming the capability required, and a single "Back to dashboard" action. Restricted navigation items stay visible but render with a lock badge and a tooltip rather than disappearing, so the operator understands the system rather than thinking it is broken.

---

## 7. BUSINESS RULES — THE INVARIANT CATALOGUE

These are extracted from the source use cases and are **authoritative**. Preserve every one, including the exact error messages, which the test suites assert on.

### 7.1 Student registration (`RegisterStudentUseCase`)

- Requires `REGISTER_STUDENT`.
- `firstName`, `middleName`, `lastName` are **all mandatory** (Ethiopian three-part naming).
  → `Validation Error: Student first name, middle name, and last name are all mandatory.`
- `phone` required, trimmed length ≥ 9.
  → `Validation Error: A valid Ethiopian phone number (e.g. +251 9... or 09...) is required.`
- `totalFee` must be a number > 0.
  → `Validation Error: Total training course fee must be greater than 0 ETB.`
- An optional initial payment may be supplied in the same request. When present:
  - amount > 0 → `Validation Error: Initial paid amount must be a positive number greater than 0 ETB.`
  - amount ≤ totalFee → `Validation Error: Initial payment (X ETB) cannot exceed the course fee (Y ETB).` (amounts formatted with thousands separators)
  - `transactionNumber`, `paidAccount`, `payerName` all required, with the exact messages from the source.
  - **Duplicate transaction number is checked BEFORE any sequence number is allocated.** The source comments this explicitly — honour it. → `Duplicate Transaction Number: "X" already exists in payment record Y for student Z.`
- The initial payment is always `paymentCategory: 'FIRST_ROUND'` and `verificationStatus: 'PENDING'`.
- **`remainingBalance` of the new student equals `totalFee` in full, even when an initial payment was recorded.** A pending payment does not reduce the balance. `verifiedPaidAmount: 0`, `pendingPaidAmount: <initial amount>`.
- Student `status` starts `ACTIVE`, `cocTransitionAt: null`.
- Student code format: `SOL-{YYYY}-{00001}` (5-digit zero-padded).
- Writes audit `REGISTER_STUDENT` on `STUDENTS` with payload `{ studentId, fullName, category, totalFee, initialPaymentId?, initialAmount? }`.
- **The whole operation is atomic.** Student + payment + proof + sequences + audit either all commit or all roll back.

### 7.2 Recording a payment (`RecordPaymentUseCase`)

- Requires `RECORD_PAYMENT_PENDING` — available to both roles.
- Student must exist (lookup by UUID **or** by student code).
  → `Validation Error: Student record "X" not found in database.`
- `paidAmount` must be > 0 → `Validation Error: Payment amount must be a valid positive number greater than 0 ETB.`
- `transactionNumber` required → `Validation Error: Transaction / reference number is required.`
- `payerName` required → `Validation Error: Payer full name is required.`
- `paidAccount` required → `Validation Error: Paid account / phone number is required.`
- **Transaction number is globally unique across all payments.** On collision:
  → `Duplicate Transaction: Transaction number "X" is already registered in receipt {receiptNumber} ({studentName}).`
  Enforce with the DB unique index as well as the pre-check, and handle the Prisma `P2002` race by converting it to the same `ConflictError`.
- The payment's own `remainingBalance` field is a **projection**: `max(0, (totalFee − liveVerifiedPaid) − thisAmount)`. It is computed from **verified** payments only.
- Always created as `PENDING`, `verifiedBy: null`, `verifiedAt: null`, `rejectionReason: null`.
- Payment code `SOL-PAY-{YYYY}-{000001}` (6-digit), receipt code `SOL-REC-{YYYY}-{000001}` (6-digit), allocated from independent sequences.
- `paymentDate` defaults to today (Addis Ababa date) when absent. It may not be in the future, and may not precede the student's `registeredAt` date. *(New rule — the source does not validate this and it is a real gap: add it with message `Validation Error: Payment date cannot be in the future.` and `Validation Error: Payment date cannot precede the trainee's registration date.`)*
- Writes audit `RECORD_PAYMENT` with payload `{ paymentId, studentId, amount, method, txNumber }`.
- New payments appear at the **top** of lists (the source uses `prepend`) — order by `createdAt DESC`.

### 7.3 Verifying a payment (`VerifyPaymentUseCase`)

- **Super Admin only** → `Access Denied: Only Super Admin can verify payments.`
- Payment must exist → `Payment X not found.`
- Already `VERIFIED` → `Payment {paymentId} is already verified.` (HTTP 422)
- Already `REJECTED` → `Payment {paymentId} was rejected and cannot be verified. Please record a corrected entry.` (HTTP 422)
- Sets `VERIFIED`, `verifiedBy`, `verifiedByName`, `verifiedAt = now`, clears `rejectionReason`.
- **Then recalculates the owning student's authoritative balance:** `remainingBalance = max(0, totalFee − SUM(verified payments))`, and writes it to both the payment row and the student row.
- A Super Admin **may verify a payment they recorded themselves** (the source permits it; there is only one Super Admin, so a strict four-eyes rule would deadlock the system). Record this in the audit log and surface it in the UI as a self-verification note, so the pattern is visible to an auditor. Add a `SELF_VERIFICATION` flag to the audit payload.
- Verification must be **idempotent under concurrency**: two simultaneous verify calls on the same payment must result in exactly one state change and one audit row. Use `UPDATE ... WHERE id = ? AND verification_status = 'PENDING'` and treat a zero-row result as the already-verified error.
- Writes audit `VERIFY_PAYMENT` with `{ paymentId, studentCode, amount, verifiedAt }`.

### 7.4 Rejecting a payment (`RejectPaymentUseCase`)

- Super Admin only → `Access Denied: Only Super Admin can reject payments.`
- `rejectionReason` is mandatory and non-blank → `Rejection reason is mandatory.` *(Add a 5–500 character bound.)*
- Already `VERIFIED` → `Payment {paymentId} is already verified and cannot be rejected.`
- Already `REJECTED` → `Payment {paymentId} has already been rejected.`
- Sets `REJECTED`, stores the trimmed reason, sets `verifiedBy`/`verifiedAt` to the rejecting admin and the moment of rejection.
- **A rejected payment never affects any balance.**
- Rejection is terminal — a rejected payment cannot be re-verified or edited. Corrections are made by recording a new payment with a new transaction number.
- Writes audit `REJECT_PAYMENT` with `{ paymentId, studentCode, amount, reason }`.

### 7.5 Student lifecycle (`UpdateStudentStatusUseCase`)

- Super Admin only → `Access Denied: Only Super Admin can change student lifecycle status.`
- Valid targets: `ACTIVE`, `COC_READY`, `CANCELLED`, `ARCHIVED` → `Valid student status is required (ACTIVE, COC_READY, CANCELLED, ARCHIVED).`
- Moving to `COC_READY` stamps `cocTransitionAt = now`. Moving back to `ACTIVE` sets `cocTransitionAt = null`. Other statuses leave it untouched.
- Audit action is `MOVE_TO_COC_READY` for a transition to COC_READY, otherwise `REVERT_TO_ACTIVE`, with payload `{ previousStatus, newStatus, cocTransitionAt }`.
- Returns the student enriched with their live payment ledger.
- *(New guard rails — the source allows any transition; add these and surface them as confirmations rather than hard blocks where noted.)*
  - Moving a student with a non-zero `remainingBalance` to `COC_READY` requires an explicit `acknowledgeOutstandingBalance: true` flag; without it → `InvalidStateError: Trainee {code} still has an outstanding balance of X ETB. Confirm the exception to proceed.` The UI shows a clear warning dialog that names the amount.
  - Moving a student to `COC_READY` while they have `PENDING` payments warns in the same way.
  - `CANCELLED` and `ARCHIVED` are terminal: returning from them to `ACTIVE` is Super-Admin-only and always audited.

### 7.6 Editing trainee details (`UpdateStudentDetailsUseCase`)

- Requires `EDIT_STUDENT_INFO` — both roles.
- **Editable:** `phone`, `alternativePhone`, `emergencyContact`, `emergencyPhone`, `program`, `machineryCategory`, `licenseType`.
- **Immutable:** names, gender, `studentId` code, `totalFee`, `status`, `registeredAt`, `createdBy`. Changing a fee or a name is a governance action, not an edit — if it is ever needed it must be a separate, Super-Admin-only, fully audited use case. Do not expose it now.
- `phone` must stay ≥ 9 characters → `Validation Error: Primary phone number must be at least 9 characters.`
- Changing `machineryCategory` **must also update the denormalised `machineryCategory` on every one of that student's payments** (the source does this; keep it, inside the same transaction).
- Audit `UPDATE_STUDENT` with `{ updatedFields }`. Record before/after values for each changed field — richer than the source and necessary for a real audit trail.

### 7.7 Purging completed COC candidates (`PurgeCompletedCOCStudentsUseCase`)

This is the most delicate rule in the system. Read it twice.

- Super Admin only → `Access Denied: Only Super Admin can purge completed COC student records.`
- Requires a non-empty array of ids → `Validation Error: Select at least one candidate to purge.`
- Accepts either internal UUIDs or student codes.
- **Payments are NEVER deleted.** For every payment belonging to a purged student: set `studentStatusAtDeletion = 'COC_COMPLETED'`, populate `studentSnapshot` with the trainee's identifying details, set `studentId = NULL`, and bump `updatedAt`.
- Only then delete the student rows.
- Returns the number of students purged.
- Audit `PURGE_COC_STUDENTS` on entity id `BATCH-{timestamp}` with `{ purgedCount, studentIds, studentCodes, retainedPaymentsCount }`.
- *(New guards — add these.)* Only students with `status === 'COC_READY'` may be purged → `InvalidStateError: Only COC_READY candidates can be purged. {code} is {status}.` The operation requires a typed confirmation phrase in the UI (`PURGE` typed literally). All of it happens in one transaction.
- After a purge, financial reports and receipts for those payments must still render the trainee's name and category from `studentSnapshot`. This is a hard acceptance criterion.

### 7.8 Ledger derivation (`enrichStudentWithLedger`) — the financial heart

```
verifiedPaidAmount = Σ paidAmount WHERE verificationStatus = 'VERIFIED'
pendingPaidAmount  = Σ paidAmount WHERE verificationStatus = 'PENDING'
remainingBalance   = max(0, totalFee − verifiedPaidAmount)
```
Rejected payments contribute to nothing. `remainingBalance` is clamped at zero — overpayment never produces a negative balance, but an overpayment **must** raise a visible warning in the UI and be flagged in the financial report. Keep this function pure and unit-test it exhaustively (see `BACKEND_TEST_CASES.md` §2).

### 7.9 System statistics (`GetSystemStatsUseCase`)

```
totalStudents            = count of all students
activeStudents           = count WHERE status = 'ACTIVE'
cocReadyStudents         = count WHERE status = 'COC_READY'
pendingApprovalsCount    = count of payments WHERE status = 'PENDING'
pendingApprovalsAmount   = Σ paidAmount of those
totalVerifiedCollected   = Σ paidAmount WHERE status = 'VERIFIED'   (includes purged students' retained payments)
totalOutstandingBalance  = Σ remainingBalance over all students
```
Compute these with SQL aggregates, not by loading rows into Node. `totalVerifiedCollected` deliberately spans retained payments of purged trainees — lifetime revenue must not drop when the roster is cleaned.

### 7.10 COC roster report (`GetCOCReadyReportUseCase`)

- Only `status === 'COC_READY'` **and** `cocTransitionAt != null`.
- Filters: `fromDate`/`toDate` compared against the **date part** of `cocTransitionAt`; `category` compared case-insensitively; `'ALL'` means no filter.
- The PDF header carries: organisation `Solana Machinery Rentals and License Center`, title `Official Candidate Roster - COC Ready Evaluation`, `generatedAt`, `generatedBy` (full name of the Super Admin), the filter range, the category filter, and the candidate count.

### 7.11 Student search and filters (`GetStudentsUseCase`)

Search matches, case-insensitively, any of: full name (first + middle + last), student code, phone, **transaction number of any of their payments**, **receipt number of any of their payments**. Implement server-side with a single SQL query — a Postgres trigram index (`pg_trgm`) on the name/code/phone columns plus a join to payments. Do not load and filter in JavaScript.

Filters: `status` (plus `ALL`), `category` (plus `ALL`), `verificationStatus` (`VERIFIED` = has at least one verified payment; `PENDING` = has at least one pending payment), `financialStatus` (`FULLY_PAID` = `remainingBalance <= 0`; `UNPAID` = `remainingBalance > 0`).

Add **pagination** (default 25, max 100) and **sorting** (registeredAt, name, balance, status) — the source has neither.

### 7.12 Audit log

- Append-only. Enforced by the DB rules in 4.3 and by never exposing update/delete paths.
- Super Admin only to read → `Access Denied: Only Super Administrator is authorized to inspect system audit logs.`
- Newest first, paginated, filterable by action type, entity, actor, and date range.
- Every mutation writes exactly one audit row **inside the same transaction as the mutation**. If the audit write fails, the mutation rolls back.
- Action types in use: `BOOTSTRAP_SUPER_ADMIN`, `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGIN_BLOCKED`, `LOGOUT`, `PASSWORD_CHANGED`, `CREATE_SUB_ADMIN`, `DEACTIVATE_SUB_ADMIN`, `REACTIVATE_SUB_ADMIN`, `RESET_SUB_ADMIN_PASSWORD`, `DELETE_SUB_ADMIN`, `REGISTER_STUDENT`, `UPDATE_STUDENT`, `MOVE_TO_COC_READY`, `REVERT_TO_ACTIVE`, `PURGE_COC_STUDENTS`, `RECORD_PAYMENT`, `VERIFY_PAYMENT`, `REJECT_PAYMENT`, `UPLOAD_PROOF`, `VIEW_PROOF`, `EXPORT_COC_ROSTER`, `EXPORT_FINANCIAL_REPORT`, `SYSTEM_RESET`.
- Audit payloads must never contain a password, a password hash, a session token, or a full file blob.

---

## 8. IDENTIFIERS, SEQUENCES, AND MONEY

### 8.1 Identifiers

- **Primary keys:** `uuid()` generated by the database. The source generates ids as `` `pay-${Date.now()}` `` and `` `stu-${Date.now()}-${random}` `` — these collide under concurrent writes and must be removed completely.
- **Human-readable codes:** allocated only from the `sequences` table.
  - Student: `SOL-{YYYY}-{NNNNN}` — 5 digits
  - Payment: `SOL-PAY-{YYYY}-{NNNNNN}` — 6 digits
  - Receipt: `SOL-REC-{YYYY}-{NNNNNN}` — 6 digits
- Sequences reset per calendar year (keyed by `name` + `year`).
- The "next student code" preview shown in the registration modal is a **peek** — it must be labelled as provisional in the UI, because the committed code may differ if another operator registers first. Never reserve a code at modal-open time.

### 8.2 Transactional sequence allocation (replaces the broken in-memory counter)

```ts
// Inside the same prisma.$transaction as the entity insert:
const [row] = await tx.$queryRaw<{ current: number }[]>`
  INSERT INTO sequences (name, year, current, updated_at)
  VALUES (${name}, ${year}, 1, now())
  ON CONFLICT (name, year)
  DO UPDATE SET current = sequences.current + 1, updated_at = now()
  RETURNING current
`;
```
This is atomic, gap-free under contention, and needs no advisory locks. A concurrency test (10 parallel registrations → 10 distinct sequential codes) is mandatory.

### 8.3 Money

- Stored as `Decimal(12, 2)` in Postgres.
- Handled as `Prisma.Decimal` / `decimal.js-light` in all server code. **No `+`, `-`, `*` on money as JS numbers anywhere.** Write a small `Money` helper (`add`, `sub`, `max`, `isZero`, `gt`, `toFixed2`, `fromInput`) and use it exclusively.
- Serialised to the client as a **string** (`"45000.00"`), never as a float. The DTO boundary converts.
- Formatted for display with `new Intl.NumberFormat('en-ET', { style: 'currency', currency: 'ETB', minimumFractionDigits: 2 })`, producing e.g. `ETB 45,000.00`. Centralise this in `src/lib/format/money.ts`.
- Inputs accept digits, one decimal point, and optional thousands separators; strip separators before validation. Reject more than 2 decimal places → `Validation Error: Amount cannot have more than 2 decimal places.`
- Add a lint rule or a code review check: `paidAmount` and `totalFee` must never be passed to `Number()`.

### 8.4 Dates and timezone

- Everything is stored as `timestamptz` (UTC) except `payment_date`, which is a calendar `date`.
- "Today", date pickers, date-range filters, and report headers are all computed in `Africa/Addis_Ababa`. Use `date-fns-tz` with `TZ_NAME = 'Africa/Addis_Ababa'` from a single module. Never use `new Date().toISOString().split('T')[0]` for a business date — that is the source's bug and it is wrong for any user west of UTC.

---

## 9. PAYMENT PROOF FILES

The prototype fakes this entirely. Build it properly.

- Accepted types: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`. **Validated by magic bytes** (`file-type`), not by the client-supplied MIME or extension.
- Max size 5 MB per file, max 3 proofs per payment.
- Images are re-encoded with `sharp` (strips EXIF including GPS, caps the longest edge at 2000 px, converts to WebP at quality 82). PDFs are stored as-is but size- and type-checked. Never re-serve an uploaded byte stream without validation.
- Compute and store `sha256` of the stored object. Reject a proof whose checksum already exists on **another** payment, with `ConflictError: This exact proof image is already attached to payment X. Verify you are not re-using a receipt.` — this catches the most common fraud pattern in this domain.
- `StorageProvider` interface: `put(key, buffer, contentType)`, `get(key)`, `delete(key)`, `exists(key)`.
  - `LocalDiskProvider` — writes under `STORAGE_LOCAL_DIR` (outside `public/`), filename = `{paymentUuid}/{proofUuid}.{ext}`. Never under `public/`: that would make proofs world-readable.
  - `S3Provider` — any S3-compatible bucket, private ACL.
- Serving: `GET /api/v1/payments/[paymentId]/proofs/[proofId]` → `requireUser()` → authorise (Super Admin, or the sub-admin who recorded the payment) → stream with `Content-Type`, `Content-Disposition: inline`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`. Write a `VIEW_PROOF` audit row. **No public URLs, no signed URLs with long TTLs, no direct filesystem paths in any API response.**
- Upload flow: the proof is uploaded as part of the payment Server Action using `FormData`. If the DB transaction fails, delete the stored object (compensating action). If storage fails, the transaction rolls back. Never leave an orphan in either direction.
- The UI shows an upload progress bar, a thumbnail preview before submit, client-side size/type pre-checks (as a convenience, never as the control), and a clear error when a file is rejected.

---

## 10. PROJECT STRUCTURE

```
.
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                        # dev demo data only; refuses in production
├── scripts/
│   ├── bootstrap-super-admin.ts
│   └── check-env.ts
├── src/
│   ├── env.ts                         # zod-validated process.env, imported by all server code
│   ├── middleware.ts
│   ├── app/
│   │   ├── layout.tsx                 # fonts, globals.css, Toaster
│   │   ├── globals.css
│   │   ├── error.tsx  not-found.tsx  loading.tsx
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── change-password/page.tsx
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx             # shell: Sidebar + Header; calls requireUser()
│   │   │   ├── page.tsx               # Dashboard
│   │   │   ├── students/
│   │   │   │   ├── page.tsx           # ?status=ACTIVE|COC_READY&q=&page=
│   │   │   │   └── [studentId]/page.tsx
│   │   │   ├── verification/page.tsx  # pending payments queue
│   │   │   ├── reports/
│   │   │   │   ├── financial/page.tsx
│   │   │   │   └── coc-roster/page.tsx
│   │   │   ├── audit/page.tsx         # SUPER_ADMIN
│   │   │   └── settings/
│   │   │       ├── users/page.tsx     # SUPER_ADMIN: sub-admin management
│   │   │       └── account/page.tsx
│   │   └── api/
│   │       ├── health/route.ts
│   │       └── v1/
│   │           ├── auth/{login,logout,me}/route.ts
│   │           ├── students/route.ts        + [id]/route.ts + [id]/status/route.ts
│   │           ├── payments/route.ts        + [id]/verify/route.ts + [id]/reject/route.ts
│   │           ├── payments/[paymentId]/proofs/[proofId]/route.ts
│   │           ├── reports/coc-ready/route.ts
│   │           ├── stats/route.ts
│   │           └── admin/{sub-admins,audit-logs}/route.ts
│   ├── domain/                        # PORTED — pure, zero dependencies
│   │   ├── entities/  errors/  policies/  ports/
│   ├── application/                   # PORTED — use cases, now async
│   │   ├── use-cases/{students,payments,users,reporting,system}/
│   │   ├── dtos/
│   │   └── schemas/                   # zod schemas (Section 11)
│   ├── infrastructure/
│   │   ├── prisma/
│   │   │   ├── client.ts              # singleton, dev-HMR-safe
│   │   │   └── {User,Student,Payment,AuditLog,Sequence}Repository.ts
│   │   ├── storage/{StorageProvider.ts,LocalDiskProvider.ts,S3Provider.ts}
│   │   ├── security/{password.ts,session.ts,rate-limit.ts}
│   │   └── container.ts               # per-request factory — NOT a module singleton
│   ├── server/
│   │   ├── auth/{get-session.ts,require-user.ts,require-capability.ts}
│   │   └── actions/                   # Server Actions, one file per aggregate
│   │       ├── student-actions.ts  payment-actions.ts
│   │       ├── user-actions.ts     auth-actions.ts  system-actions.ts
│   ├── components/
│   │   ├── layout/{sidebar.tsx,header.tsx,restricted-panel.tsx}
│   │   ├── dashboard/  students/  payments/  reports/  audit/  users/
│   │   ├── brand/machinery-vectors.tsx
│   │   └── ui/                        # button, input, select, dialog, badge, table,
│   │                                  # skeleton, empty-state, stat-card, can, confirm-dialog
│   ├── lib/
│   │   ├── format/{money.ts,date.ts,phone.ts}
│   │   ├── export/{coc-roster-pdf.ts,financial-pdf.ts,csv.ts}
│   │   ├── http/{error-mapper.ts,api-result.ts}
│   │   └── logger.ts
│   └── types/
├── tests/
│   ├── unit/  integration/  e2e/
│   └── fixtures/  helpers/
├── docker-compose.yml                 # postgres:16 + adminer for local dev
├── .env.example
├── BACKEND_TEST_CASES.md
├── FRONTEND_TEST_CASES.md
└── README.md
```

**Server-only enforcement:** `src/infrastructure/**`, `src/application/**`, `src/server/**`, and `src/env.ts` must each start with `import 'server-only';`. Any accidental client import then fails the build instead of leaking secrets into the bundle. Add a test that greps the client bundle for `DATABASE_URL`, `argon2`, and `PrismaClient`.

---

## 11. VALIDATION SCHEMAS (Zod — single source of truth)

Define these in `src/application/schemas/` and derive the DTO types with `z.infer`. The same schema validates on the client (react-hook-form resolver) and on the server (Server Action / Route Handler). Client validation is UX; server validation is the control.

```ts
// Shared primitives
export const ethiopianPhone = z.string().trim()
  .min(9, 'A valid Ethiopian phone number is required.')
  .max(20)
  .regex(/^(\+?251|0)?9\d{8}$|^(\+?251|0)?7\d{8}$/, 'Enter a valid Ethiopian mobile number (09XXXXXXXX or +2519XXXXXXXX).');

export const moneyString = z.string().trim()
  .transform(s => s.replace(/,/g, ''))
  .refine(s => /^\d+(\.\d{1,2})?$/.test(s), 'Enter a valid amount with at most 2 decimal places.')
  .refine(s => new Decimal(s).gt(0), 'Amount must be greater than 0 ETB.');

export const personName = z.string().trim().min(2).max(50)
  .regex(/^[\p{L}\p{M}'\-\s]+$/u, 'Names may contain letters, apostrophes and hyphens only.');
```

Required schemas: `loginSchema`, `changePasswordSchema`, `createSubAdminSchema`, `registerStudentSchema` (with the nested `initialPaymentSchema` and a `superRefine` enforcing `initialAmount <= totalFee`), `updateStudentDetailsSchema`, `updateStudentStatusSchema`, `recordPaymentSchema`, `rejectPaymentSchema` (reason 5–500 chars), `purgeStudentsSchema` (non-empty array + literal confirmation `"PURGE"`), `studentFiltersSchema` (with pagination defaults and `max(100)`), `paymentFiltersSchema`, `cocReportFiltersSchema` (with `fromDate <= toDate`), `auditFiltersSchema`, `proofUploadSchema`.

Every schema: `.strict()` so unknown keys are rejected rather than silently dropped. Trim every string. Normalise every phone number to a canonical `+2519XXXXXXXX` form before storage, while displaying the operator's preferred local format.

---

## 12. API SURFACE

### 12.1 Convention

- **Server Actions are the primary write path** for the UI (progressive enhancement, built-in origin check, no manual fetch/CSRF plumbing, works with `useActionState`).
- **Route Handlers under `/api/v1/**` exist for:** the login/logout/me endpoints, proof streaming, the health check, and as a stable surface for future integrations and for the backend test suite.
- Both paths call **the same use case**. Business logic lives in exactly one place. A Route Handler that duplicates a Server Action's logic is a defect.

### 12.2 Response envelope

Success: `200/201` with the resource, or `{ data: T[], page, pageSize, total, totalPages }` for collections.

Error (always this shape — the test suites assert on it):
```json
{ "error": "Human readable message.", "code": "VALIDATION_ERROR", "fields": { "phone": "..." }, "requestId": "01HX..." }
```

Status mapping — **port `errorMapper.ts` exactly**:

| Domain error | HTTP |
|---|---|
| `ValidationError` | 400 |
| `AuthorizationError` | 403 |
| `NotFoundError` | 404 |
| `ConflictError` | 409 |
| `InvalidStateError` | 422 |
| unauthenticated | 401 |
| rate limited | 429 |
| anything else | 500 (message replaced with a generic string; details logged with the requestId, never returned) |

Never return a stack trace, a Prisma error message, a SQL fragment, or a file path to a client.

### 12.3 Endpoint table

| Method | Path | Capability | Notes |
|---|---|---|---|
| POST | `/api/v1/auth/login` | public | rate limited, constant-time, sets session cookie |
| POST | `/api/v1/auth/logout` | authenticated | revokes current session |
| POST | `/api/v1/auth/logout-all` | authenticated | revokes all sessions of the user |
| GET | `/api/v1/auth/me` | authenticated | returns `PublicUser` + capability map |
| POST | `/api/v1/auth/change-password` | `AUTH_SELF` | requires current password |
| GET | `/api/v1/students` | authenticated | filters, search, pagination, sorting |
| POST | `/api/v1/students` | `REGISTER_STUDENT` | optional initial payment, multipart for proof |
| GET | `/api/v1/students/[id]` | authenticated | by UUID or student code; includes ledger |
| PATCH | `/api/v1/students/[id]` | `EDIT_STUDENT_INFO` | editable fields only |
| PATCH | `/api/v1/students/[id]/status` | `MOVE_STUDENT_TO_COC` / `REVERT_STUDENT_TO_ACTIVE` | Super Admin |
| POST | `/api/v1/students/purge` | `DELETE_CLEARED_COC_STUDENT` | batch, confirmation phrase, retains payments |
| GET | `/api/v1/payments` | authenticated | **scoped by role** (see 6.3 layer 3) |
| POST | `/api/v1/payments` | `RECORD_PAYMENT_PENDING` | multipart; always PENDING |
| PATCH | `/api/v1/payments/[id]/verify` | `VERIFY_PAYMENT` | Super Admin; idempotent |
| PATCH | `/api/v1/payments/[id]/reject` | `REJECT_PAYMENT` | Super Admin; reason required |
| GET | `/api/v1/payments/[id]/proofs/[proofId]` | `VIEW_PAYMENT_PROOF` | streams, audited |
| GET | `/api/v1/stats` | authenticated | role-shaped: sub-admins get operational counts only, not revenue |
| GET | `/api/v1/reports/coc-ready` | `DOWNLOAD_COC_PDF_LIST` | JSON payload for the client PDF generator |
| GET | `/api/v1/reports/financial` | `EXPORT_FINANCIAL_REPORT` | aggregates by period/method/status |
| GET | `/api/v1/admin/sub-admins` | `MANAGE_SUB_ADMINS` | list |
| POST | `/api/v1/admin/sub-admins` | `MANAGE_SUB_ADMINS` | create; returns temp password once |
| PATCH | `/api/v1/admin/sub-admins/[id]` | `MANAGE_SUB_ADMINS` | activate/deactivate/reset password |
| DELETE | `/api/v1/admin/sub-admins/[id]` | `MANAGE_SUB_ADMINS` | per the rules in 5.2 |
| GET | `/api/v1/admin/audit-logs` | `VIEW_AUDIT_LOGS` | paginated, filterable |
| GET | `/api/health` | public | `{ status, version, db: 'up'\|'down', time }`; no secrets |

`POST /api/v1/admin/reset-seed` — dev only, `NODE_ENV !== 'production'`, Super Admin, confirmation phrase. Returns 404 in production.

---

## 13. FRONTEND

### 13.1 Rendering model

- **Reads:** React Server Components. The page reads `searchParams`, calls the use case through the container, and passes plain serialisable props down. No `useEffect` data fetching for primary data.
- **Writes:** Server Actions invoked from client components, with `useActionState` for pending/error state and `useOptimistic` where it genuinely helps (verify/reject in the queue). After a mutation: `revalidatePath()` the affected routes.
- **Filter/search/pagination state lives in the URL** (`?status=ACTIVE&q=abebe&page=2&sort=registeredAt.desc`). This makes views shareable and bookmarkable and removes the client-side filtering entirely. Debounce the search input 300 ms and update the URL with `router.replace` + `startTransition`.
- `loading.tsx` + `<Suspense>` with **skeletons that match the real layout** — no spinner-only screens, no layout shift.
- Keep the component tree shallow and mark only genuinely interactive leaves `'use client'`. Modals, forms, charts, and tables are client; shells, lists, and stat rows are server.

### 13.2 Route map and role visibility

| Route | Purpose | SUPER_ADMIN | SUB_ADMIN |
|---|---|:--:|:--:|
| `/login` | Login | public | public |
| `/change-password` | Forced/voluntary password change | ✅ | ✅ |
| `/` | Dashboard | full KPIs incl. revenue | operational KPIs only |
| `/students?status=ACTIVE` | Active roster | ✅ | ✅ |
| `/students?status=COC_READY` | COC-ready roster | ✅ | read-only |
| `/students/[id]` | Trainee detail + ledger | ✅ | ✅ (no verify/status controls) |
| `/verification` | Pending payments queue | ✅ act | ✅ view own submissions, no actions |
| `/reports/financial` | Financial reports & export | ✅ | 🔒 restricted panel |
| `/reports/coc-roster` | COC roster PDF + purge | ✅ | 🔒 restricted panel |
| `/audit` | Audit trail | ✅ | 🔒 restricted panel |
| `/settings/users` | Sub-admin management | ✅ | 🔒 restricted panel |
| `/settings/account` | Own profile & password | ✅ | ✅ |

### 13.3 Design system — polish is a requirement, not a nice-to-have

Keep the prototype's visual language (it is already coherent) and tighten it:

- **Palette:** slate neutrals (`slate-50` canvas, white cards, `slate-200` borders, `slate-900` sidebar), `emerald` for verified/success, `amber` for pending, `red` for rejected/destructive, `blue` for informational. Define these as CSS custom properties in `globals.css` under `@theme` so Tailwind v4 picks them up, and never hardcode a hex in a component.
- **Typography:** Plus Jakarta Sans for UI, JetBrains Mono for codes, amounts, transaction numbers, and receipt numbers. Load with `next/font` (self-hosted, `display: swap`) — the prototype relies on fonts being present but never loads them, so text currently falls back to system fonts.
- **Radii/elevation:** `rounded-xl` cards, single hairline border, shadow only on overlays and on hover. No heavy drop shadows.
- **Density:** this is a back-office tool used all day — compact rows, `text-xs`/`text-sm` body, generous touch targets on mobile (min 44 px).
- **Status pills:** one component, one mapping, used everywhere. `PENDING` amber, `VERIFIED` emerald, `REJECTED` red, `ACTIVE` blue, `COC_READY` violet, `CANCELLED`/`ARCHIVED` slate.
- **Numbers:** always right-aligned, always monospace, always `ETB 45,000.00`. Negative or overpaid values visually flagged.
- **Dark mode:** not required. Do not half-build it.
- **Every list has three states:** loading skeleton, empty state (icon + one sentence + the primary action), and error state (what failed + a retry button). The prototype has none of these; this is one of the most visible quality gaps to close.
- **Every destructive action** goes through a confirm dialog that names the exact entity and consequence. Purge and reset additionally require typing a confirmation phrase.
- **Toasts** (`sonner`): success is brief and specific (`Payment SOL-PAY-2026-000042 verified — ETB 15,000.00 applied to SOL-2026-00007`), errors persist until dismissed and carry the server's message.
- **Print:** keep the `@media print` rules from `index.css`. Receipts and the COC roster must print cleanly on A4 with the `no-print` chrome hidden. Verify by printing, not by assuming.
- **Accessibility:** semantic landmarks, labelled inputs, `aria-live` on the toast region (the prototype does this — keep it), visible focus rings, full keyboard operability of modals (focus trap, Escape to close, focus restored on close), `prefers-reduced-motion` respected, and 4.5:1 contrast minimum. Run `axe` in the E2E suite.
- **Responsive:** sidebar collapses to an overlay drawer below `lg` (the prototype already does this — keep it). Tables become stacked cards below `md`, never horizontally scrolling 12-column grids on a phone.

### 13.4 Component migration map

| Legacy component | New location | Changes required |
|---|---|---|
| `App.tsx` | `app/(dashboard)/layout.tsx` + per-route pages | Dissolve the giant `activeTab` switch into real routes. Modal state moves to URL params or local state per route. |
| `useSolanaApplication.ts` | **delete** | Replaced by RSC reads + Server Actions. This hook is the prototype's architecture; it has no place in the target. |
| `Sidebar.tsx` | `components/layout/sidebar.tsx` | Keep groups (`OPERATIONS`, `GOVERNANCE & RECORDS`) and lucide icons. **Remove the user-switcher and the reset-seed button.** Nav items become `<Link>` with `usePathname()` active state. Restricted items get a lock badge. |
| `Header.tsx` | `components/layout/header.tsx` | Add a real user menu: name, role pill, Account, Sign out. |
| `DashboardView.tsx` | `app/(dashboard)/page.tsx` + `components/dashboard/*` | Stat cards become a server component fed by SQL aggregates. Role-shape the revenue tiles. |
| `StudentListView.tsx` | `app/(dashboard)/students/page.tsx` + `components/students/student-table.tsx` | Server-side filtering/pagination via searchParams; `@tanstack/react-table` for the grid. |
| `StudentDetailModal.tsx` (660 lines) | `app/(dashboard)/students/[studentId]/page.tsx` | **Promote the modal to a full page** — it holds the ledger, the edit form, and the payment history, which is too much for a modal. Split into `student-header`, `student-ledger-summary`, `student-edit-form`, `student-payment-history`. |
| `RegisterStudentModal.tsx` (573 lines) | `components/students/register-student-dialog.tsx` | Split into a 2-step wizard (trainee details → optional initial payment) with `react-hook-form` + the Zod resolver. Show the provisional next student code. |
| `RecordPaymentModal.tsx` | `components/payments/record-payment-dialog.tsx` | Real file upload with progress. Live display of current balance and projected balance after verification — clearly labelled *projected*. |
| `PendingPaymentsView.tsx` | `app/(dashboard)/verification/page.tsx` | Verify/reject via Server Actions with optimistic updates; rejection reason dialog with a character counter. **Remove `onSwitchToSuperAdmin`.** |
| `FinancialReportsView.tsx` (755 lines) | `app/(dashboard)/reports/financial/page.tsx` + `components/reports/*` | Aggregates computed in SQL, not in the browser. Split the file. Super Admin only. |
| `COCReportsView.tsx` (510 lines) | `app/(dashboard)/reports/coc-roster/page.tsx` | PDF generation stays client-side via jsPDF against API data. Purge flow gets the typed confirmation. |
| `AuditLogsView.tsx` | `app/(dashboard)/audit/page.tsx` | Server-side pagination and filters. Expandable payload viewer. |
| `RevenueTrendsChart.tsx` | `components/dashboard/revenue-trends-chart.tsx` | `'use client'`; receives pre-aggregated series as props. Accessible: data table fallback + `aria-label`. |
| `ReceiptModal.tsx` | `components/payments/receipt-dialog.tsx` | Keep print layout and `#printable-receipt`. Must render from `studentSnapshot` when the student was purged. |
| `ProofPreviewModal.tsx` | `components/payments/proof-preview-dialog.tsx` | Loads from the authenticated streaming endpoint, not from a data URL. Handles PDF and image. |
| `ErrorBoundary.tsx` | `components/error-boundary.tsx` + `app/**/error.tsx` | Keep; add route-level error boundaries. |
| `MachineryVectors.tsx` | `components/brand/machinery-vectors.tsx` | Keep unchanged. |
| `*pdfGenerator.ts`, `csvExporter.ts` | `lib/export/*` | Keep, including the CSV injection guard. Add the generating user and timestamp to every export, and write an audit row when an export runs. |

**No component in the new codebase may exceed ~300 lines.** The 755-, 660-, and 573-line prototype files must be split.

---

## 14. ERROR HANDLING AND OBSERVABILITY

- One `DomainError` hierarchy, already defined — do not invent a parallel one.
- Server Actions return a discriminated result, they do not throw across the boundary:
  `type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string; code: DomainErrorCode; fields?: Record<string,string> }`
- Unexpected errors: log with `pino` at `error` with the `requestId`, the actor id, the route, and the stack; return the generic message plus the `requestId` so an operator can quote it to support.
- `app/error.tsx` and `app/(dashboard)/**/error.tsx`: friendly recovery UI with a "Try again" that calls `reset()`, plus the request id.
- `app/not-found.tsx`: for unknown trainees/payments.
- Prisma error translation: `P2002` → `ConflictError` naming the conflicting field; `P2025` → `NotFoundError`; `P2003` → `ValidationError` about a related record. Never surface a raw Prisma message.
- Structured request logging: method, path, status, duration, actor id, request id. Exclude bodies containing passwords or file bytes.
- `/api/health` checks DB connectivity with a 2-second timeout and reports `up`/`down` without leaking the connection string.
- Graceful degradation: if the storage provider is unreachable, payments can still be recorded **without** a proof, and the UI says so clearly. Money must never be blocked by an image upload.

---

## 15. SECURITY CHECKLIST

### 15.1 The specific holes in the prototype — each must be verifiably closed

1. `x-user-id` / `x-user-role` header impersonation → **removed entirely.** Add a test asserting these headers have zero effect.
2. `resolveActorOrFallback()` executing writes as `allUsers[1]` when unauthenticated → **removed.** No code path may ever synthesise an actor.
3. Unauthenticated `POST /students`, `POST /payments`, `PATCH /students/:id` → all authenticated and capability-checked.
4. Public `GET /students`, `/payments`, `/stats` → all authenticated and role-scoped.
5. `token-${username}` as a bearer token → replaced by hashed random session tokens.
6. Login with no password verification → real Argon2/bcrypt verification.
7. Database in `localStorage`, readable and writable by any script on the page → PostgreSQL, server-side only.
8. Proof images as base64 data URLs in client storage → authenticated streaming endpoint.
9. `Date.now()`-based ids → database UUIDs.
10. Non-atomic sequence counters → transactional `INSERT ... ON CONFLICT DO UPDATE RETURNING`.
11. `Payment.student` with `onDelete: Cascade` while the purge use case promises to retain payments → `SetNull` + snapshot.
12. Fake seeded password hash committed in source (`$2b$10$wK1...` for `solana2026`) → **never commit a credential.** No default password exists in the repo.

### 15.2 Baseline controls

- Security headers (via `next.config.ts` headers or middleware): `Content-Security-Policy` (no `unsafe-eval`; `unsafe-inline` for styles only if Tailwind v4 requires it, with a nonce for scripts), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` denying camera/microphone/geolocation.
- CSRF: Server Actions carry Next.js's built-in origin check — keep it. For Route Handlers that mutate, verify `Origin`/`Sec-Fetch-Site` against the allowlist and reject mismatches with 403.
- Rate limits: login (5/username/15 min, 10/IP/15 min), write endpoints (60/user/min), proof upload (20/user/hour), export (10/user/hour).
- Input: every boundary Zod-validated and `.strict()`. Parameterised queries only (Prisma does this; any `$queryRaw` uses tagged-template interpolation, never string concatenation).
- Output: React escapes by default. No `dangerouslySetInnerHTML` anywhere. CSV exports keep the formula-injection guard. PDF exports sanitise user-supplied text.
- Secrets: only in environment variables, validated at boot, never in the client bundle, never logged. `.env*` in `.gitignore`; `.env.example` holds names and dummy values only.
- Dependencies: `npm audit` clean of high/critical in CI; pinned lockfile.
- Logs: never a password, token, session cookie, or full file payload. IPs and user agents are stored for audit and that is intentional.
- Backups: document `pg_dump` cadence and a tested restore procedure in the README. A backup you have never restored is not a backup.

---

## 16. CONFIGURATION

`.env.example` (names and dummy values only — never a real secret):

```bash
# Core
NODE_ENV=development
APP_URL=http://localhost:3000
APP_NAME="Solana Machinery Rentals & License Center"
TZ=Africa/Addis_Ababa

# Database
DATABASE_URL=postgresql://solana:solana@localhost:5432/solana_machinery?schema=public

# Sessions
SESSION_COOKIE_NAME=solana_session
SESSION_TTL_HOURS=12
SESSION_IDLE_TIMEOUT_MINUTES=120
SESSION_SECRET=replace-with-32-bytes-base64

# Policy
MAX_SUB_ADMINS=2
PASSWORD_MIN_LENGTH=12
LOGIN_MAX_ATTEMPTS=5
LOGIN_LOCKOUT_MINUTES=15

# Storage
STORAGE_DRIVER=local            # local | s3
STORAGE_LOCAL_DIR=./.storage/proofs
MAX_PROOF_SIZE_MB=5
MAX_PROOFS_PER_PAYMENT=3
# S3_ENDPOINT= S3_REGION= S3_BUCKET= S3_ACCESS_KEY_ID= S3_SECRET_ACCESS_KEY=

# Bootstrap (used once, then remove from the environment)
BOOTSTRAP_SUPER_ADMIN_USERNAME=
BOOTSTRAP_SUPER_ADMIN_EMAIL=
BOOTSTRAP_SUPER_ADMIN_FULL_NAME=
BOOTSTRAP_SUPER_ADMIN_PASSWORD=

# Observability
LOG_LEVEL=info
```

`src/env.ts` parses all of this with Zod and **throws at import time** on anything missing or malformed, with a message naming the variable. Production additionally requires `SESSION_SECRET` ≥ 32 bytes and `APP_URL` to be `https://`.

`MAX_SUB_ADMINS` defaults to **2** to match the stated requirement, but it is configuration rather than a hardcoded constant so the centre can grow without a code change. Do not scatter the number `2` through the codebase.

Scripts in `package.json`:
```
dev, build, start, lint, typecheck, format,
db:up (docker compose up -d), db:migrate, db:migrate:deploy, db:seed, db:studio, db:reset,
bootstrap:super-admin,
test, test:unit, test:integration, test:e2e, test:coverage,
verify  (= typecheck && lint && test:unit && test:integration)
```

---

## 17. EXECUTION PLAN — PHASES AND VERIFICATION GATES

Do not proceed past a failing gate. Report at each gate.

### Phase 0 — Foundation
Next.js 15 + TS strict + Tailwind v4 + ESLint flat config + Prettier + husky. `docker-compose.yml` with Postgres 16. `src/env.ts`. `src/lib/logger.ts`. Folder skeleton from Section 10. `.env.example`. Unzip the source to `/_legacy/` and gitignore it.
**Gate:** `npm run dev` serves a styled placeholder; `npm run typecheck && npm run lint` clean; `npm run db:up` gives a reachable Postgres; `src/env.ts` fails loudly when `DATABASE_URL` is removed.

### Phase 1 — Data layer
Final `schema.prisma` (Section 4) + the raw-SQL constraint migration + `pg_trgm` extension. Prisma singleton. All five repositories implementing the async ports. `Sequence` allocation helper. `Money` helper. Timezone helper.
**Gate:** `prisma migrate dev` applies cleanly from an empty DB; `prisma validate` passes; a scratch integration test inserts a user/student/payment and reads them back; **each DB constraint from 4.3 is proven by a failing insert**; the 10-parallel-sequence test yields 10 distinct codes.

### Phase 2 — Domain + application port
Port `domain/**` verbatim (imports fixed, async ports). Port all 15 use cases with async execution, Prisma repositories, `prisma.$transaction` wrapping, Money arithmetic, and **unchanged error messages**. Zod schemas (Section 11).
**Gate:** `BACKEND_TEST_CASES.md` §1–§5 pass. Every error message in Section 7 is asserted by a test. Coverage on `src/domain/**` and `src/application/**` ≥ 90%.

### Phase 3 — Auth
`password.ts`, `session.ts`, `rate-limit.ts`. `getSession`/`requireUser`/`requireCapability`. Login/logout/me/change-password. Middleware. `bootstrap-super-admin.ts`. Login and change-password pages.
**Gate:** `BACKEND_TEST_CASES.md` §6–§7 pass. Bootstrap refuses a second run. `x-user-role: SUPER_ADMIN` on a sub-admin session grants nothing. Deactivating a user kills their session on the next request. Lockout triggers at 5 failures and expires.

### Phase 4 — API surface
Every Route Handler from 12.3. Error envelope + mapper. Role-scoped queries. Pagination/sorting/search in SQL.
**Gate:** `BACKEND_TEST_CASES.md` §8–§12 pass. Every endpoint returns 401 unauthenticated and 403 for the wrong role. No response body anywhere contains `passwordHash`.

### Phase 5 — Proof storage
`StorageProvider` + local and S3 drivers. Upload inside the payment action with compensating delete. Magic-byte validation, `sharp` normalisation, checksum dedupe. Authenticated streaming route.
**Gate:** `BACKEND_TEST_CASES.md` §13 passes. A `.exe` renamed to `.png` is rejected. A 6 MB file is rejected. Sub-admin A cannot read sub-admin B's proof. No file lands in `public/`.

### Phase 6 — Application shell and core screens
Root layout with fonts and Toaster. Sidebar/Header (no user switcher). `ui/` primitives. Dashboard, students list, student detail page, verification queue. Server Actions for every mutation. Skeletons, empty states, error boundaries.
**Gate:** `FRONTEND_TEST_CASES.md` §1–§6 pass. Both roles can complete their core journeys. No `useEffect` fetching of primary data. No component over 300 lines.

### Phase 7 — Reports, audit, user management
Financial reports (SQL aggregates), COC roster + PDF + purge flow, audit trail, sub-admin management with the show-once temporary password, account settings.
**Gate:** `FRONTEND_TEST_CASES.md` §7–§11 pass. The COC PDF matches the legacy layout. A purged trainee's receipt still renders their name from the snapshot. A sub-admin sees the restricted panel on all four restricted routes.

### Phase 8 — Hardening and polish
Security headers, CSP, rate limits, all 429 paths. Accessibility pass with `axe`. Responsive pass at 360/768/1024/1440. Print verification for receipts and the roster. Performance: no N+1 (log and inspect queries), indexes confirmed with `EXPLAIN`, bundle analysed, LCP < 2.5 s on simulated slow 3G. Loading/empty/error states audited on every list.
**Gate:** all of `BACKEND_TEST_CASES.md` and `FRONTEND_TEST_CASES.md` pass. Lighthouse ≥ 90 on Performance, Accessibility, Best Practices. Zero `axe` violations at serious or critical. `npm audit` clean of high/critical.

### Phase 9 — Production readiness
README (architecture, local setup, migration and bootstrap runbook, backup/restore, troubleshooting). CI: typecheck → lint → unit → integration → build → E2E. Dockerfile (multi-stage, non-root). Seed script production-guarded. Delete `/_legacy/`. Final dependency audit and removal of anything unused (`@google/genai`, `metadata.json`, `express`, `tsx` server bits, `vite`).
**Gate:** a clean clone + `cp .env.example .env` + `npm ci && npm run db:up && npm run db:migrate && npm run bootstrap:super-admin && npm run build && npm start` yields a working production system where the only account is the Super Admin, who logs in, is forced to change the password, creates two sub-admins, and completes a full trainee-to-COC lifecycle. CI green on a fresh checkout.

---

## 18. DEFINITION OF DONE

The system is complete when all of the following are true.

**Functional**
- A single Super Admin exists, created only by the bootstrap script, and cannot be created or escalated through any UI or API path.
- The Super Admin creates and manages sub-admins up to `MAX_SUB_ADMINS`; temporary passwords are shown exactly once; deactivation logs the user out immediately.
- A sub-admin can register trainees, edit contact details, record payments with proofs, and print receipts — and can do nothing else, verified both in the UI and by direct API calls.
- Payments land `PENDING` and move no money; only the Super Admin verifies or rejects; verification recomputes the authoritative balance; rejection requires a reason and is terminal.
- Every balance in the UI equals `max(0, totalFee − Σ verified)` and ties to the sum of its payment rows to the cent.
- The trainee lifecycle works end to end: register → pay → verify → COC_READY → roster PDF → purge, with payment history intact and receipts still renderable after the purge.
- Every state change appears in the audit trail with actor, action, entity, payload, IP, timestamp, and request id; the log cannot be edited or deleted.
- Search finds a trainee by name, code, phone, transaction number, or receipt number. Filters, sorting, and pagination all work server-side.
- Exports work: COC roster PDF, financial PDF, CSV (with the injection guard), individual receipt print.

**Non-functional**
- `npm run verify` green. `tsc --noEmit` clean with `strict: true`. Zero `any`, zero `@ts-ignore`, zero skipped tests.
- Coverage ≥ 90% on `src/domain/**` and `src/application/**`, ≥ 80% overall.
- Every test case in `BACKEND_TEST_CASES.md` and `FRONTEND_TEST_CASES.md` passes.
- All twelve prototype vulnerabilities in 15.1 are closed, each with a regression test.
- Lighthouse ≥ 90 Performance/Accessibility/Best Practices; zero serious or critical `axe` violations.
- Usable at 360 px width; receipts and roster print correctly on A4.
- No secret in the repo, no secret in the client bundle, no credential in any log.
- A fresh clone reaches a running production build following only the README.

---

## 19. STANDING RULES FOR THE AGENT

1. **Preserve the business rules in Section 7 exactly**, error messages included. They encode real operational decisions and the tests assert on them.
2. **Never create an authentication bypass** — no dev backdoor, no `SKIP_AUTH` flag, no header-based impersonation, not even behind an env check.
3. **Never log, return, or commit a credential** — including temporary passwords, which exist only in the single response that creates them.
4. **Every mutation is transactional and audited.** If you cannot write the audit row, do not commit the mutation.
5. **No money arithmetic in floats. Ever.**
6. **Server-side authorisation for every operation**, regardless of what the UI shows. Hiding a button is not a permission.
7. **Validate on the server even when you validated on the client.**
8. **Write the test with the feature**, in the same change. Do not defer tests to a later phase.
9. **Stop and ask** when: a business rule is genuinely ambiguous and Section 7 does not cover it; a required decision would change the data model; a security control would have to be weakened; or a third-party service (email, SMS, payment gateway) seems necessary. State the options and your recommendation, and wait.
10. **Report honestly.** If a gate fails, say which test failed and why. Never claim a phase is complete while something is stubbed, skipped, or faked — and never leave a `TODO` standing in place of an implementation that this spec requires.

---

## APPENDIX A — Legacy defect register

Found by reading the source. Each must be fixed or consciously carried forward.

| # | File | Defect | Severity | Required action |
|---|---|---|---|---|
| 1 | `createApiRouter.ts` | `resolveActorOrFallback()` returns `allUsers[1]` for unauthenticated requests | **Critical** | Remove; require a session |
| 2 | `server.ts` | `x-user-id` / `x-user-role` headers set the actor and the role | **Critical** | Remove |
| 3 | `createApiRouter.ts` | `POST /students`, `POST /payments`, `PATCH /students/:id` have no auth | **Critical** | Authenticate + capability-check |
| 4 | `createApiRouter.ts` | `GET /students`, `/payments`, `/stats` fully public | **Critical** | Authenticate + role-scope |
| 5 | `createApiRouter.ts` | Login accepts any known username, no password check; token is `token-{username}` | **Critical** | Real verification + hashed session tokens |
| 6 | `seedData.ts` | Committed hash for the shared password `solana2026` across all three accounts | **Critical** | Remove; no default credentials |
| 7 | `StorageContext.ts` | Entire DB in `localStorage` | **Critical** | PostgreSQL |
| 8 | `schema.prisma` | `Payment.student` is `onDelete: Cascade`, contradicting the purge-retains-payments rule | **High** | `SetNull` + `studentSnapshot` |
| 9 | `schema.prisma` | `Student` has no `totalFee` column, though the domain requires it | **High** | Add `totalFee` + `remainingBalance` |
| 10 | `LocalSequenceRepository.ts` | Non-atomic counter increments | **High** | Transactional sequence table |
| 11 | `RecordPaymentUseCase.ts`, `RegisterStudentUseCase.ts` | Ids from `Date.now()` | **High** | DB UUIDs |
| 12 | `RecordPaymentUseCase.ts` | Proof metadata fabricated (`fileSize: 320000`, `fileType: 'image/png'`) | **High** | Real upload pipeline |
| 13 | throughout | Money as JS floats | **High** | Decimal |
| 14 | `useSolanaApplication.ts` | Frontend bypasses the API and runs use cases in the browser | **High** | RSC + Server Actions |
| 15 | `Sidebar.tsx` | One-click user/role switcher | **High** | Real login |
| 16 | `createApiRouter.ts` | `POST /admin/reset-seed` wipes the DB and is reachable in production | **High** | Dev-only + guarded |
| 17 | `GetStudentsUseCase.ts` | All students and payments loaded and filtered in memory | **Medium** | SQL filtering + pagination |
| 18 | `RecordPaymentUseCase.ts` | `paymentDate` unvalidated — accepts future and pre-registration dates | **Medium** | Add bounds |
| 19 | `UpdateStudentStatusUseCase.ts` | Any status transition allowed; a trainee with a balance can be marked COC_READY silently | **Medium** | Explicit acknowledgement |
| 20 | `PurgeCompletedCOCStudents` | No status check — an `ACTIVE` trainee can be purged | **Medium** | Restrict to `COC_READY` |
| 21 | various | `new Date().toISOString().split('T')[0]` used as the business date | **Medium** | Addis Ababa timezone helper |
| 22 | `RejectPaymentUseCase.ts` | Rejection reason has no length bounds | **Low** | 5–500 chars |
| 23 | `index.css` | Plus Jakarta Sans and JetBrains Mono referenced but never loaded | **Low** | `next/font` |
| 24 | `package.json` | `@google/genai` unused; `metadata.json` is AI Studio scaffolding | **Low** | Remove |
| 25 | whole repo | Zero tests | **High** | The two test-case documents |

---

## APPENDIX B — First message to send the agent

> Read `MASTER_PROMPT.md`, `BACKEND_TEST_CASES.md`, and `FRONTEND_TEST_CASES.md` in full before writing any code.
>
> Then unzip `solana-machinery-main.zip` into `/_legacy/` as reference only, gitignore it, and execute **Phase 0** of Section 17.
>
> When Phase 0's verification gate passes, report: files created, gate command output, and any deviation from the spec with your reasoning. Then stop and wait for my go-ahead before Phase 1.
>
> Do not skip phases. Do not stub anything the spec requires. If a business rule is ambiguous and Section 7 does not settle it, ask me instead of guessing.
