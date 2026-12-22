# BACKEND TEST CASES — Solana Machinery Rentals & License Center

Companion to `MASTER_PROMPT.md`. Section numbers are referenced by the phase gates in Section 17 of that document.

**Tooling:** Vitest + `@vitest/coverage-v8`. Integration tests run against a **real PostgreSQL** instance (`solana_machinery_test`), never a mock, because a large share of the invariants in this system are enforced by database constraints and transactions.

**Conventions**

- ID format: `BE-<section>-<nn>`.
- `P1` = must pass before the phase gate opens. `P2` = must pass before Phase 8. `P3` = valuable, time-permitting.
- Error assertions check **both** the `code` and the exact `message`. The messages come from the legacy use cases and are part of the contract.
- Every test is independent: truncate all tables (`TRUNCATE ... RESTART IDENTITY CASCADE`) and re-seed fixtures in `beforeEach`. No test may depend on another's ordering.
- Fixture actors: `superAdmin` (SUPER_ADMIN, active), `subAdminA` (SUB_ADMIN, active), `subAdminB` (SUB_ADMIN, active), `subAdminInactive` (SUB_ADMIN, `isActive: false`).
- Money assertions compare **decimal strings** (`"45000.00"`), never floats.

**Test harness requirements**

```ts
// tests/helpers/db.ts        — truncate + transaction wrapper + raw SQL escape hatch
// tests/helpers/factories.ts — makeUser, makeStudent, makePayment, makeProof (overridable)
// tests/helpers/auth.ts      — loginAs(user) -> { cookie }, for API-level tests
// tests/helpers/api.ts        — call(method, path, { cookie, body, form }) -> { status, body }
// tests/helpers/clock.ts     — freeze/advance time in Africa/Addis_Ababa
```

---

## §1 — Domain entities and pure functions

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-1-01 | P1 | `getStudentFullName({first:'Abebe', middle:'Kebede', last:'Tadesse'})` | `"Abebe Kebede Tadesse"` |
| BE-1-02 | P1 | Same with surrounding whitespace in each part | Trimmed, single-spaced |
| BE-1-03 | P1 | `isBankPaymentMethod` for `CBE`, `AWASH`, `DASHEN`, `BANK_TRANSFER` | `true` for each |
| BE-1-04 | P1 | `isBankPaymentMethod` for `CASH`, `TELEBIRR`, `OTHER` | `false` for each |
| BE-1-05 | P1 | `DomainError` subclasses carry the right `code` | `ValidationError→VALIDATION_ERROR`, `AuthorizationError→AUTHORIZATION_ERROR`, `NotFoundError→NOT_FOUND_ERROR`, `ConflictError→CONFLICT_ERROR`, `InvalidStateError→INVALID_STATE_ERROR` |
| BE-1-06 | P1 | `err instanceof DomainError` and `err instanceof ValidationError` both hold | `true` (prototype chain preserved after transpilation) |
| BE-1-07 | P1 | `Money.add("0.1","0.2")` | `"0.30"` exactly — proves no float drift |
| BE-1-08 | P1 | `Money.sub("45000.00","45000.00")` and `Money.max(zero, negative)` | `"0.00"`; clamping works |
| BE-1-09 | P1 | `Money.fromInput("45,000.50")` | `"45000.50"`; thousands separators stripped |
| BE-1-10 | P1 | `Money.fromInput("45000.555")` | Throws/returns invalid — more than 2 decimal places |
| BE-1-11 | P1 | `formatETB("45000")` | `"ETB 45,000.00"` |
| BE-1-12 | P1 | `todayInAddis()` at `2026-12-02T22:30:00Z` | `"2026-12-03"` — proves the timezone helper, not `toISOString().split('T')[0]` |
| BE-1-13 | P1 | `normalizePhone` for `0912345678`, `+251912345678`, `251912345678`, `0912 345 678` | All → `+251912345678` |

---

## §2 — Ledger derivation (`enrichStudentWithLedger`) — the financial heart

This function decides every balance in the product. Test it exhaustively.

| ID | Pri | Scenario (`totalFee` = 50,000) | Expected |
|---|---|---|---|
| BE-2-01 | P1 | No payments | `verifiedPaid 0`, `pendingPaid 0`, `remaining "50000.00"` |
| BE-2-02 | P1 | One PENDING 20,000 | `verifiedPaid 0`, `pendingPaid "20000.00"`, `remaining "50000.00"` — **a pending payment moves no money** |
| BE-2-03 | P1 | One VERIFIED 20,000 | `verifiedPaid "20000.00"`, `remaining "30000.00"` |
| BE-2-04 | P1 | One REJECTED 20,000 | `verifiedPaid 0`, `pendingPaid 0`, `remaining "50000.00"` — rejected contributes to nothing |
| BE-2-05 | P1 | VERIFIED 20,000 + PENDING 15,000 + REJECTED 10,000 | `verifiedPaid "20000.00"`, `pendingPaid "15000.00"`, `remaining "30000.00"` |
| BE-2-06 | P1 | VERIFIED 50,000 (exact) | `remaining "0.00"` |
| BE-2-07 | P1 | VERIFIED 60,000 (overpaid) | `remaining "0.00"` — clamped, never negative |
| BE-2-08 | P1 | Overpayment case above | An `isOverpaid` flag / overpayment amount is exposed for the UI warning |
| BE-2-09 | P1 | Many small verified payments: 33 × 333.33 | Sum is exact to the cent; no accumulated float error |
| BE-2-10 | P1 | `totalFee` as a decimal string from Prisma, payments as `Prisma.Decimal` | No `NaN`, no `"[object Object]"` anywhere in the result |
| BE-2-11 | P1 | Function called twice with the same inputs | Returns equal results, mutates neither argument (purity) |
| BE-2-12 | P2 | 500 payments on one student | Completes in < 50 ms |

---

## §3 — Access policy and the capability matrix

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-3-01 | P1 | For every capability in the matrix (Section 6.2), `hasPermission('SUPER_ADMIN', cap)` | `true` for all |
| BE-3-02 | P1 | Table-driven over all `SUB_ADMIN` rows | Matches the matrix exactly, row by row — including every `false` |
| BE-3-03 | P1 | `hasPermission('SUB_ADMIN', 'VERIFY_PAYMENT')` | `false` |
| BE-3-04 | P1 | `hasPermission(role, 'NOT_A_CAPABILITY' as any)` | `false` — unknown capability denies, never defaults open |
| BE-3-05 | P1 | `assertPermission(subAdminInactive, 'REGISTER_STUDENT')` | `AuthorizationError: User account is deactivated. Contact the Super Administrator.` — the inactive check runs **before** the capability check |
| BE-3-06 | P1 | `assertPermission(subAdminA, 'VERIFY_PAYMENT')` | `AuthorizationError` whose message names the role and the capability |
| BE-3-07 | P1 | `assertPermission(subAdminA, 'VERIFY_PAYMENT', 'custom msg')` | Custom message wins |
| BE-3-08 | P1 | `assertSuperAdmin(subAdminA)` | `AuthorizationError: Access Denied: Only Super Administrator is authorized for this action.` |
| BE-3-09 | P1 | `assertSuperAdmin(superAdmin)` where `isActive: false` | Throws the deactivated error, not success |
| BE-3-10 | P1 | `assertSuperAdmin(superAdmin)` active | Returns without throwing |
| BE-3-11 | P1 | The capability matrix object is not mutable at runtime (frozen) | Mutation attempt throws or has no effect |

---

## §4 — Student use cases

### 4.1 `RegisterStudentUseCase`

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-4-01 | P1 | Valid trainee, no initial payment, actor `subAdminA` | 1 student created; `status ACTIVE`; `cocTransitionAt null`; `remaining = totalFee`; `verifiedPaid 0`; `pendingPaid 0`; code matches `/^SOL-\d{4}-\d{5}$/` |
| BE-4-02 | P1 | Actor `superAdmin` | Also succeeds — `REGISTER_STUDENT` is granted to both roles |
| BE-4-03 | P1 | Actor `subAdminInactive` | `AuthorizationError`, nothing written, no sequence consumed |
| BE-4-04 | P1 | `middleName` blank | `Validation Error: Student first name, middle name, and last name are all mandatory.` |
| BE-4-05 | P1 | `firstName` blank / `lastName` blank | Same message (three separate cases) |
| BE-4-06 | P1 | `phone` = `"0912"` (8 chars) | `Validation Error: A valid Ethiopian phone number (e.g. +251 9... or 09...) is required.` |
| BE-4-07 | P1 | `totalFee` = 0 / negative / `"abc"` | `Validation Error: Total training course fee must be greater than 0 ETB.` (three cases) |
| BE-4-08 | P1 | Valid trainee **with** an initial payment of 20,000 on a 50,000 fee | Student + 1 payment created; payment is `PENDING`, `paymentCategory FIRST_ROUND`; **student `remaining` is still `"50000.00"`**; `pendingPaid "20000.00"` |
| BE-4-09 | P1 | Initial payment amount 0 | `Validation Error: Initial paid amount must be a positive number greater than 0 ETB.` |
| BE-4-10 | P1 | Initial payment 60,000 on a 50,000 fee | `Validation Error: Initial payment (60,000 ETB) cannot exceed the course fee (50,000 ETB).` — assert the thousands separators in the message |
| BE-4-11 | P1 | Initial payment missing `transactionNumber` | `Validation Error: Transaction / reference number is required for the initial payment.` |
| BE-4-12 | P1 | Initial payment missing `paidAccount` | `Validation Error: Paid account / sender phone number is required.` |
| BE-4-13 | P1 | Initial payment missing `payerName` | `Validation Error: Payer name is required for the initial payment.` |
| BE-4-14 | P1 | Initial payment reuses an existing transaction number | `ConflictError: Duplicate Transaction Number: "TX123" already exists in payment record SOL-PAY-... for student <name>.` |
| BE-4-15 | **P1** | The duplicate case above | **No sequence number was consumed** — `sequences.current` for `STUDENT`, `PAYMENT`, `RECEIPT` is unchanged, and no student row exists. This is the atomicity guarantee the legacy code comments on. |
| BE-4-16 | P1 | Any validation failure mid-way | Zero rows written across `students`, `payments`, `payment_proofs`, `audit_logs`, `sequences` |
| BE-4-17 | P1 | Successful registration | Exactly one `audit_logs` row, `actionType REGISTER_STUDENT`, `entityAffected STUDENTS`, `entityId` = the student code, payload containing `studentId`, `fullName`, `category`, `totalFee` |
| BE-4-18 | P1 | Registration with an initial payment | Audit payload also contains `initialPaymentId` and `initialAmount` |
| BE-4-19 | P1 | Two registrations in sequence | Codes increment by exactly 1 (`...00001` then `...00002`) |
| BE-4-20 | P1 | Registration on 1 January of a new year | Sequence restarts at `00001` under the new year |
| BE-4-21 | P1 | Optional fields omitted (`alternativePhone`, `emergencyContact`, `emergencyPhone`) | Stored as `NULL`, not `""` or `"undefined"` |
| BE-4-22 | P1 | `firstName` = `"  Abebe  "` | Stored trimmed |
| BE-4-23 | P2 | Name containing an apostrophe or hyphen (`O'Brien`, `Haile-Mariam`) | Accepted |
| BE-4-24 | P2 | `firstName` = `"<script>alert(1)</script>"` | Rejected by the name regex with a validation error |
| BE-4-25 | P1 | Registration with a proof file attached to the initial payment | Proof row created with a real `fileSize`, sniffed `fileType`, `storageKey`, `checksumSha256`, and `uploadedBy` |

### 4.2 `UpdateStudentDetailsUseCase`

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-4-30 | P1 | `subAdminA` updates `phone` | Succeeds; `updatedAt` advances; audit `UPDATE_STUDENT` written with before/after values |
| BE-4-31 | P1 | Unknown student id | `NotFoundError: Student <id> not found.` |
| BE-4-32 | P1 | `phone` = `"0912"` | `Validation Error: Primary phone number must be at least 9 characters.` |
| BE-4-33 | P1 | `alternativePhone` = `""` | Stored as `NULL` (the legacy code maps empty → undefined) |
| BE-4-34 | **P1** | `machineryCategory` changed from `Excavator` to `Bulldozer` | Student updated **and every one of that student's payment rows has its denormalised `machineryCategory` updated**, in the same transaction |
| BE-4-35 | P1 | Attempt to change `firstName` / `totalFee` / `status` / `studentId` via this use case | Field is ignored (or rejected by the `.strict()` schema); the stored value is unchanged |
| BE-4-36 | P1 | Only `program` supplied | Only `program` changes; other fields untouched |
| BE-4-37 | P1 | `program` = `"   "` (whitespace) | Ignored, previous value retained (legacy behaviour: only non-blank updates apply) |
| BE-4-38 | P1 | Lookup by student code instead of UUID | Resolves correctly |

### 4.3 `UpdateStudentStatusUseCase`

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-4-40 | P1 | `subAdminA` attempts any status change | `AuthorizationError: Access Denied: Only Super Admin can change student lifecycle status.` |
| BE-4-41 | P1 | `superAdmin` moves a fully-paid trainee `ACTIVE → COC_READY` | Succeeds; `cocTransitionAt` is set to now; audit `MOVE_TO_COC_READY` with `{previousStatus, newStatus, cocTransitionAt}` |
| BE-4-42 | P1 | `COC_READY → ACTIVE` | Succeeds; `cocTransitionAt` back to `null`; audit `REVERT_TO_ACTIVE` |
| BE-4-43 | P1 | `→ CANCELLED` | Succeeds; `cocTransitionAt` left untouched |
| BE-4-44 | P1 | `status` = `"GRADUATED"` (invalid) | `Validation Error: Valid student status is required (ACTIVE, COC_READY, CANCELLED, ARCHIVED).` |
| BE-4-45 | P1 | `status` missing | Same validation error |
| BE-4-46 | P1 | Unknown student | `NotFoundError: Student <id> not found.` |
| BE-4-47 | **P1** | Trainee with `remaining > 0` → `COC_READY` **without** `acknowledgeOutstandingBalance` | `InvalidStateError` naming the exact outstanding amount; no change written |
| BE-4-48 | P1 | Same, **with** `acknowledgeOutstandingBalance: true` | Succeeds; the audit payload records the acknowledged outstanding amount |
| BE-4-49 | P1 | Trainee with a PENDING payment → `COC_READY` without acknowledgement | `InvalidStateError` mentioning the pending payment |
| BE-4-50 | P1 | Return value | Student enriched with the live ledger (`verifiedPaidAmount`, `pendingPaidAmount`, `remainingBalance`, `payments[]`) |
| BE-4-51 | P2 | Setting the status to its current value | Idempotent; either a no-op with no audit row or one audit row — assert the chosen behaviour explicitly |
| BE-4-52 | P1 | DB constraint check | A direct SQL update setting `status='COC_READY'` with `coc_transition_at=NULL` is rejected by `students_coc_transition_required` |

### 4.4 `PurgeCompletedCOCStudentsUseCase` — the retention guarantee

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-4-60 | P1 | `subAdminA` attempts a purge | `AuthorizationError: Access Denied: Only Super Admin can purge completed COC student records.` |
| BE-4-61 | P1 | Empty array | `Validation Error: Select at least one candidate to purge.` |
| BE-4-62 | P1 | Non-array input | Same validation error |
| BE-4-63 | **P1** | Purge one `COC_READY` trainee who has 3 payments (2 verified, 1 rejected) | Student row deleted; **all 3 payment rows still exist**; each has `studentStatusAtDeletion = 'COC_COMPLETED'`, `studentId = NULL`, a populated `studentSnapshot`, and a bumped `updatedAt` |
| BE-4-64 | **P1** | Payment proofs of a purged trainee | Still exist and are still retrievable via the authorised endpoint |
| BE-4-65 | P1 | Return value | Number of students actually purged |
| BE-4-66 | P1 | Audit row | `actionType PURGE_COC_STUDENTS`, `entityId` matching `/^BATCH-/`, payload with `purgedCount`, `studentIds`, `studentCodes`, `retainedPaymentsCount` |
| BE-4-67 | P1 | Batch of 3 trainees by mixed UUIDs and student codes | All 3 resolved and purged; count = 3 |
| BE-4-68 | P1 | Array contains one unknown id | Known ones purged, count reflects only those; no error (legacy filters rather than throws) |
| BE-4-69 | **P1** | Attempt to purge an `ACTIVE` trainee | `InvalidStateError: Only COC_READY candidates can be purged. SOL-2026-00001 is ACTIVE.` — nothing deleted |
| BE-4-70 | **P1** | `totalVerifiedCollected` before vs after a purge | **Unchanged** — lifetime revenue must not drop when the roster is cleaned |
| BE-4-71 | P1 | `totalStudents` / `activeStudents` after a purge | Decrease correctly |
| BE-4-72 | **P1** | DB-level: delete a student row directly in SQL | Their payment rows survive with `student_id` set to `NULL` (proves `onDelete: SetNull`, not `Cascade`) |
| BE-4-73 | P1 | Failure injected after the payment update, before the student delete | Full rollback: payments unchanged, student still present, no audit row |
| BE-4-74 | P1 | Receipt data for a purged trainee's payment | Renders the trainee's name, code, and machinery category from `studentSnapshot` |

---

## §5 — Payment use cases

### 5.1 `RecordPaymentUseCase`

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-5-01 | P1 | `subAdminA` records 10,000 for an existing trainee | Payment created `PENDING`; `verifiedBy null`; `verifiedAt null`; `rejectionReason null`; `recordedBy = subAdminA.id` |
| BE-5-02 | P1 | `superAdmin` records a payment | Also `PENDING` — **the Super Admin recording does not auto-verify** |
| BE-5-03 | P1 | Unknown student | `Validation Error: Student record "X" not found in database.` (a `NotFoundError`, per the legacy code) |
| BE-5-04 | P1 | Lookup by student code | Resolves |
| BE-5-05 | P1 | `paidAmount` 0 / negative / `"abc"` | `Validation Error: Payment amount must be a valid positive number greater than 0 ETB.` (three cases) |
| BE-5-06 | P1 | `transactionNumber` blank or whitespace | `Validation Error: Transaction / reference number is required.` |
| BE-5-07 | P1 | `payerName` blank | `Validation Error: Payer full name is required.` |
| BE-5-08 | P1 | `paidAccount` blank | `Validation Error: Paid account / phone number is required.` |
| BE-5-09 | **P1** | Transaction number already used | `ConflictError: Duplicate Transaction: Transaction number "TX1" is already registered in receipt SOL-REC-... (<student name>).` |
| BE-5-10 | P1 | Transaction number differing only by surrounding whitespace | Treated as a duplicate (trimmed before comparison) |
| BE-5-11 | P1 | Codes allocated | `paymentId` matches `/^SOL-PAY-\d{4}-\d{6}$/`, `receiptNumber` matches `/^SOL-REC-\d{4}-\d{6}$/`, both unique |
| BE-5-12 | **P1** | Projected `remainingBalance` on the payment row: fee 50,000, existing verified 20,000, new payment 10,000 | `"20000.00"` — computed from **verified** payments only, ignoring other pending ones |
| BE-5-13 | P1 | Same but with another PENDING 15,000 already present | Still `"20000.00"` — pending payments are excluded from the projection |
| BE-5-14 | P1 | Payment exceeding the remaining balance | Accepted (overpayment is allowed) but the result exposes an overpayment flag; the student's `remaining` stays clamped at `"0.00"` after verification |
| BE-5-15 | P1 | `paymentDate` omitted | Defaults to today in `Africa/Addis_Ababa` |
| BE-5-16 | **P1** | `paymentDate` tomorrow | `Validation Error: Payment date cannot be in the future.` |
| BE-5-17 | **P1** | `paymentDate` before the trainee's `registeredAt` date | `Validation Error: Payment date cannot precede the trainee's registration date.` |
| BE-5-18 | P1 | Audit row | `RECORD_PAYMENT` on `PAYMENTS`, `entityId` = the payment code, payload `{paymentId, studentId, amount, method, txNumber}` |
| BE-5-19 | P1 | Payment with a proof file | Proof row created; `fileSize` is the real byte length (**not** the legacy hardcoded `320000`); `fileType` is sniffed from magic bytes; `uploadedBy` set |
| BE-5-20 | P1 | Denormalised fields on the new payment | `studentName`, `studentCode`, `machineryCategory` match the student |
| BE-5-21 | P1 | List ordering after three records | Newest first (`createdAt DESC`) |
| BE-5-22 | P1 | Each `PaymentMethod` enum value | All 7 accepted; an unknown method is rejected by the schema |
| BE-5-23 | P1 | Each `PaymentCategory` enum value | All 4 accepted |
| BE-5-24 | P1 | Amount `"12345.67"` | Stored and returned exactly, to the cent |
| BE-5-25 | P1 | Amount `9999999999.99` (schema max for `Decimal(12,2)`) | Accepted; one order of magnitude more is rejected rather than silently overflowing |

### 5.2 `VerifyPaymentUseCase`

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-5-30 | P1 | `subAdminA` verifies | `AuthorizationError: Access Denied: Only Super Admin can verify payments.` — payment still `PENDING` |
| BE-5-31 | P1 | `superAdmin` verifies a PENDING payment | `VERIFIED`; `verifiedBy`, `verifiedByName`, `verifiedAt` set; `rejectionReason` cleared |
| BE-5-32 | P1 | Unknown payment | `NotFoundError: Payment X not found.` |
| BE-5-33 | P1 | Lookup by payment code instead of UUID | Resolves |
| BE-5-34 | P1 | Already `VERIFIED` | `InvalidStateError: Payment SOL-PAY-... is already verified.` → HTTP 422 |
| BE-5-35 | P1 | Already `REJECTED` | `InvalidStateError: Payment SOL-PAY-... was rejected and cannot be verified. Please record a corrected entry.` |
| BE-5-36 | **P1** | Fee 50,000; verify a 20,000 payment | Student `remainingBalance` becomes `"30000.00"`; the payment row's own `remainingBalance` is also updated to `"30000.00"` |
| BE-5-37 | **P1** | Verify a second payment of 30,000 | Student `remaining "0.00"`; `verifiedPaidAmount "50000.00"` |
| BE-5-38 | P1 | Verify an overpayment (fee 50,000, verified total 60,000) | Student `remaining "0.00"` — clamped, never negative; overpayment surfaced as a flag |
| BE-5-39 | P1 | Verifying does **not** change other pending payments | Their status and amounts are untouched |
| BE-5-40 | P1 | Audit row | `VERIFY_PAYMENT`, payload `{paymentId, studentCode, amount, verifiedAt}` |
| BE-5-41 | P1 | Super Admin verifies a payment they recorded themselves | Allowed; audit payload carries `SELF_VERIFICATION: true` |
| BE-5-42 | **P1** | Two concurrent verify calls on the same payment | Exactly one succeeds; the other gets the already-verified `InvalidStateError`; exactly **one** audit row exists; the balance is applied exactly once |
| BE-5-43 | P1 | Verify a payment whose student was purged (`studentId NULL`) | Either rejected with a clear `InvalidStateError`, or succeeds without attempting a student update — assert the chosen behaviour; never a crash |
| BE-5-44 | P1 | Failure injected after the payment update, before the student update | Full rollback: payment still `PENDING`, student balance unchanged, no audit row |

### 5.3 `RejectPaymentUseCase`

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-5-50 | P1 | `subAdminA` rejects | `AuthorizationError: Access Denied: Only Super Admin can reject payments.` |
| BE-5-51 | P1 | `superAdmin` rejects with a valid reason | `REJECTED`; reason stored trimmed; `verifiedBy`/`verifiedAt` set to the rejecting admin and now |
| BE-5-52 | P1 | Reason blank or whitespace | `Validation Error: Rejection reason is mandatory.` |
| BE-5-53 | P1 | Reason 4 chars / 501 chars | Validation error on the 5–500 bound (two cases) |
| BE-5-54 | P1 | Already `VERIFIED` | `InvalidStateError: Payment SOL-PAY-... is already verified and cannot be rejected.` |
| BE-5-55 | P1 | Already `REJECTED` | `InvalidStateError: Payment SOL-PAY-... has already been rejected.` |
| BE-5-56 | **P1** | Student balance before vs after a rejection | **Identical** — rejection moves no money |
| BE-5-57 | P1 | Audit row | `REJECT_PAYMENT`, payload `{paymentId, studentCode, amount, reason}` |
| BE-5-58 | P1 | Attempt to verify after rejecting | Blocked (BE-5-35) — rejection is terminal |
| BE-5-59 | P1 | Record a corrected payment with a **new** transaction number after a rejection | Succeeds — the correction path works |
| BE-5-60 | P1 | DB constraint | A direct SQL update to `REJECTED` with a `NULL` reason is rejected by `payments_rejection_reason_required` |

### 5.4 Query use cases

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-5-70 | P1 | `GetStudentsUseCase` with no filters | All students, each enriched with their ledger |
| BE-5-71 | P1 | Search by partial full name, case-insensitive | Matches |
| BE-5-72 | P1 | Search by student code (partial, lowercase) | Matches |
| BE-5-73 | P1 | Search by phone (partial) | Matches |
| BE-5-74 | **P1** | Search by a payment's **transaction number** | Returns the owning student |
| BE-5-75 | **P1** | Search by a payment's **receipt number** | Returns the owning student |
| BE-5-76 | P1 | Search with no match | Empty array, not an error |
| BE-5-77 | P1 | `status` filter, including `ALL` | Filters correctly; `ALL` returns everything |
| BE-5-78 | P1 | `category` filter, case-insensitive | Filters correctly |
| BE-5-79 | P1 | `verificationStatus=VERIFIED` | Only students with ≥1 verified payment; students with zero payments excluded |
| BE-5-80 | P1 | `verificationStatus=PENDING` | Only students with ≥1 pending payment |
| BE-5-81 | P1 | `financialStatus=FULLY_PAID` | Only `remaining <= 0` |
| BE-5-82 | P1 | `financialStatus=UNPAID` | Only `remaining > 0` |
| BE-5-83 | P1 | Two filters combined (status + financialStatus) | Both applied (AND) |
| BE-5-84 | P1 | Pagination: 30 students, `page=2&pageSize=25` | 5 rows returned; `total 30`, `totalPages 2` |
| BE-5-85 | P1 | `pageSize=500` | Clamped to 100 |
| BE-5-86 | P1 | Sorting by `registeredAt`, `name`, `balance`, `status`, asc and desc | Correct order in each case |
| BE-5-87 | **P1** | Filtering, search, and pagination are executed in SQL | Query log shows a single bounded query with `LIMIT`; no full-table fetch into Node |
| BE-5-88 | P1 | `getNextStudentCode()` | Returns the peek value and **does not** consume the sequence |
| BE-5-89 | P1 | `GetSystemStatsUseCase` over a known fixture | Every one of the 7 fields matches hand-computed values |
| BE-5-90 | P1 | `GetCOCReadyReportUseCase` | Only `COC_READY` with non-null `cocTransitionAt`; date range filters on the date part; `category` case-insensitive; `ALL` disables each filter |
| BE-5-91 | P1 | COC report where `fromDate > toDate` | Validation error |
| BE-5-92 | P1 | `GetAuditLogsUseCase(subAdminA)` | `AuthorizationError: Access Denied: Only Super Administrator is authorized to inspect system audit logs.` |
| BE-5-93 | P1 | `GetAuditLogsUseCase(superAdmin)` | Returns logs, newest first |
| BE-5-94 | P2 | Stats with 10,000 students and 40,000 payments | Returns in < 500 ms using SQL aggregates |

---

## §6 — Authentication

### 6.1 Bootstrap

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-6-01 | P1 | Bootstrap on an empty DB with valid env | One `SUPER_ADMIN` created; `isActive true`; `mustChangePassword true`; audit `BOOTSTRAP_SUPER_ADMIN` written with `actorName SYSTEM_BOOTSTRAP` |
| BE-6-02 | **P1** | Bootstrap run a second time | Exit code 1, message `A Super Administrator already exists. Bootstrap can only run once. Use the application to manage accounts.`; no second user |
| BE-6-03 | P1 | Missing `BOOTSTRAP_SUPER_ADMIN_PASSWORD` in a non-interactive run | Exit non-zero listing the required variables |
| BE-6-04 | P1 | Password failing the policy | Rejected with the specific rule that failed; no user created |
| BE-6-05 | P1 | Stdout of a successful run | Contains the username; **never contains the password** |
| BE-6-06 | **P1** | Direct SQL insert of a second `SUPER_ADMIN` | Rejected by the `one_super_admin_only` unique index |
| BE-6-07 | P1 | Stored hash | Matches `/^\$argon2id\$/` (or `/^\$2[aby]\$/` for bcrypt); the plaintext appears nowhere in the row |

### 6.2 Login

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-6-10 | P1 | Correct credentials | 200; `Set-Cookie` with `httpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production; one `sessions` row whose `tokenHash` ≠ the cookie value |
| BE-6-11 | P1 | Response body | `PublicUser` + capability map; **no** `passwordHash`, no token in the body |
| BE-6-12 | P1 | Wrong password | 401 `{error:"Invalid username or password.", code:"AUTH_INVALID_CREDENTIALS"}` |
| BE-6-13 | **P1** | Unknown username | **Byte-identical** response to BE-6-12 |
| BE-6-14 | **P1** | Inactive account with the correct password | **Byte-identical** response to BE-6-12 — no account-state leak |
| BE-6-15 | **P1** | Response timing: unknown user vs wrong password, 50 samples each | Medians within 50 ms — a dummy hash verification runs for unknown users |
| BE-6-16 | P1 | Username case and surrounding whitespace variations | Login succeeds (case-insensitive, trimmed) |
| BE-6-17 | P1 | Audit on success | `LOGIN_SUCCESS` with IP and user agent; `lastLoginAt` updated; `failedLoginCount` reset to 0 |
| BE-6-18 | P1 | Audit on failure | `LOGIN_FAILED`; **the attempted password appears in no log, no audit payload, and no log file** |
| BE-6-19 | **P1** | 5 consecutive failures then a 6th with the **correct** password | 6th returns 429 with `Retry-After`; `lockedUntil` is set; login still blocked |
| BE-6-20 | P1 | After `lockedUntil` passes (clock advanced) | Correct credentials succeed; counters reset |
| BE-6-21 | P1 | 11 attempts from one IP across different usernames | 11th returns 429 (IP limit) |
| BE-6-22 | P1 | SQL-injection payload as the username | 401, no error leak, DB intact |
| BE-6-23 | P1 | Login with `mustChangePassword: true` | Session created; `me` reports the flag; every non-exempt route redirects to `/change-password` |
| BE-6-24 | P1 | Oversized body (1 MB username) | 400/413, no crash |

### 6.3 Sessions, logout, password change

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-6-30 | P1 | `GET /auth/me` with a valid cookie | 200 with the user and capabilities |
| BE-6-31 | P1 | No cookie | 401 `AUTH_REQUIRED` |
| BE-6-32 | P1 | Forged/random cookie value | 401; no DB row matched |
| BE-6-33 | P1 | Cookie for a session past `expiresAt` | 401; the session is treated as dead |
| BE-6-34 | P1 | Cookie for a session idle beyond the idle timeout | 401 |
| BE-6-35 | P1 | Cookie for a revoked session | 401 |
| BE-6-36 | **P1** | Cookie for a user deactivated **after** login | 401 on the very next request — instant revocation is the reason for DB-backed sessions |
| BE-6-37 | P1 | `POST /auth/logout` | 200; `revokedAt` set; cookie cleared; the cookie no longer works |
| BE-6-38 | P1 | `POST /auth/logout-all` with 3 active sessions | All 3 revoked |
| BE-6-39 | P1 | `lastSeenAt` update throttling | At most one write per minute per session under rapid requests |
| BE-6-40 | P1 | Change password with the wrong current password | 400/401; password unchanged |
| BE-6-41 | P1 | Change password with a policy-violating new password | Rejected naming the failed rule |
| BE-6-42 | P1 | Change password with the same value as the current one | Rejected |
| BE-6-43 | P1 | Successful change | Hash changes; `mustChangePassword` cleared; **all other** sessions revoked, the current one kept; audit `PASSWORD_CHANGED` |
| BE-6-44 | P1 | Login with the old password afterwards | 401 |
| BE-6-45 | P2 | Session sweep | Sessions expired > 30 days are deleted; active ones are not |

---

## §7 — RBAC enforcement at the transport layer

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-7-01 | **P1** | `x-user-id: <superAdmin.id>` sent on an unauthenticated request to every mutating endpoint | 401 on all — the header has **zero** effect (legacy hole #2) |
| BE-7-02 | **P1** | `x-user-role: SUPER_ADMIN` sent on a valid `subAdminA` session, against every Super-Admin endpoint | 403 on all |
| BE-7-03 | **P1** | `Authorization: Bearer token-superadmin` with no cookie | 401 — the legacy token scheme is gone (hole #5) |
| BE-7-04 | **P1** | Unauthenticated `POST /api/v1/students`, `POST /api/v1/payments`, `PATCH /api/v1/students/:id` | 401 on all; **nothing is written** (hole #1 and #3 — the `allUsers[1]` fallback must be gone) |
| BE-7-05 | **P1** | Unauthenticated `GET /api/v1/students`, `/payments`, `/stats` | 401 on all (hole #4) |
| BE-7-06 | P1 | Table-driven: every endpoint in Section 12.3 × {no session, subAdmin session, superAdmin session} | Status matches the capability table exactly; no endpoint is missing from the table |
| BE-7-07 | P1 | A `SUB_ADMIN` session on each Super-Admin-only endpoint | 403 with `code: 'AUTHORIZATION_ERROR'` and a message naming the restriction |
| BE-7-08 | P1 | A deactivated user's live session on any endpoint | 401/403 everywhere |
| BE-7-09 | **P1** | Domain guard still fires when the transport guard is bypassed (call the use case directly with a sub-admin actor) | `AuthorizationError` — defence in depth, not a single gate |
| BE-7-10 | P1 | Mutating Route Handler with a foreign `Origin` header | 403 |
| BE-7-11 | P1 | Server Action invoked with a mismatched origin | Rejected by Next.js's built-in check |
| BE-7-12 | **P1** | Grep every API response body across the whole suite | No occurrence of `passwordHash`, `$argon2`, `$2b$`, `tokenHash`, or `DATABASE_URL` |
| BE-7-13 | P1 | `GET /api/v1/payments` as `subAdminA` where `subAdminB` recorded some payments | Only `subAdminA`'s own records are returned (data-layer scoping, not UI filtering) |
| BE-7-14 | P1 | `GET /api/v1/stats` as a sub-admin | Revenue fields absent or zeroed per the role-shaping rule; operational counts present |
| BE-7-15 | P1 | `POST /api/v1/admin/reset-seed` with `NODE_ENV=production` | 404 even for the Super Admin |

---

## §8 — Students API

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-8-01 | P1 | `GET /students` authenticated | 200 `{data, page, pageSize, total, totalPages}` |
| BE-8-02 | P1 | Query params mirror §5.4 filters | Same results as the use case tests |
| BE-8-03 | P1 | `page=0`, `page=-1`, `page=abc`, `pageSize=0` | 400 with field-level errors, never a 500 |
| BE-8-04 | P1 | `POST /students` valid, as a sub-admin | 201 with the created student (and the initial payment when supplied) |
| BE-8-05 | P1 | `POST /students` with an unknown extra field | 400 — `.strict()` rejects it rather than dropping it silently |
| BE-8-06 | P1 | `POST /students` validation failure | 400 with `fields` keyed by input name, suitable for form display |
| BE-8-07 | P1 | `POST /students` duplicate transaction number | 409 `CONFLICT_ERROR` |
| BE-8-08 | P1 | `GET /students/:id` by UUID and by code | 200 both; includes the ledger and the payment history |
| BE-8-09 | P1 | `GET /students/:nonexistent` | 404 `NOT_FOUND_ERROR` |
| BE-8-10 | P1 | `GET /students/<malformed uuid>` | 404 or 400, never a 500 |
| BE-8-11 | P1 | `PATCH /students/:id` editable fields | 200 |
| BE-8-12 | P1 | `PATCH /students/:id` attempting `totalFee` or `status` | 400 or ignored; value unchanged |
| BE-8-13 | P1 | `PATCH /students/:id/status` as a sub-admin | 403 |
| BE-8-14 | P1 | `PATCH /students/:id/status` as the Super Admin, valid | 200 with the enriched student |
| BE-8-15 | P1 | `PATCH /students/:id/status` already verified-state conflict (BE-4-47) | 422 |
| BE-8-16 | P1 | `POST /students/purge` as a sub-admin | 403 |
| BE-8-17 | P1 | `POST /students/purge` without the confirmation phrase | 400 |
| BE-8-18 | P1 | `POST /students/purge` valid | 200 `{count}`; retention rules from §4.4 hold |
| BE-8-19 | P1 | Malformed JSON body | 400, never a 500 |
| BE-8-20 | P1 | Every error response | Includes `requestId`; contains no stack trace, no SQL, no file path |
| BE-8-21 | P2 | 61 writes in a minute by one user | 61st returns 429 with `Retry-After` |

---

## §9 — Payments API

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-9-01 | P1 | `GET /payments` authenticated | 200 paginated; role-scoped per BE-7-13 |
| BE-9-02 | P1 | `GET /payments?verificationStatus=PENDING` | Only pending |
| BE-9-03 | P1 | `GET /payments?from=&to=&method=&category=&studentId=` | Each filter applied; combinations AND together |
| BE-9-04 | **P1** | `GET /payments` includes retained payments of purged trainees | Present, flagged `studentStatusAtDeletion = COC_COMPLETED`, rendering from the snapshot |
| BE-9-05 | P1 | `POST /payments` valid, as a sub-admin | 201, status `PENDING` |
| BE-9-06 | P1 | `POST /payments` duplicate transaction number | 409 with the exact message from BE-5-09 |
| BE-9-07 | P1 | `POST /payments` with multipart proof | 201; proof metadata real, not fabricated |
| BE-9-08 | P1 | `PATCH /payments/:id/verify` as a sub-admin | 403; payment unchanged |
| BE-9-09 | P1 | `PATCH /payments/:id/verify` as the Super Admin | 200; balances recomputed |
| BE-9-10 | P1 | `PATCH /payments/:id/verify` twice | Second returns 422 |
| BE-9-11 | P1 | `PATCH /payments/:id/reject` without a reason | 400 |
| BE-9-12 | P1 | `PATCH /payments/:id/reject` valid | 200 |
| BE-9-13 | P1 | `PATCH /payments/:unknown/verify` | 404 |
| BE-9-14 | P1 | Money fields in every payments response | Decimal **strings**, never floats (assert `typeof === 'string'`) |
| BE-9-15 | P2 | `GET /payments` with 40,000 rows, page 1 | < 300 ms; `EXPLAIN` shows the verification-status index in use |

---

## §10 — Reports and statistics API

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-10-01 | P1 | `GET /stats` as the Super Admin | All 7 fields, values matching the fixture |
| BE-10-02 | P1 | `GET /stats` as a sub-admin | Role-shaped per BE-7-14 |
| BE-10-03 | P1 | `GET /reports/coc-ready` as a sub-admin | 403 |
| BE-10-04 | P1 | `GET /reports/coc-ready` as the Super Admin | 200 with `organization`, `reportTitle`, `generatedAt`, `generatedBy`, `filterDateRange`, `categoryFilter`, `candidateCount`, `candidates[]` |
| BE-10-05 | P1 | Exact header values | `organization = "Solana Machinery Rentals and License Center"`, `reportTitle = "Official Candidate Roster - COC Ready Evaluation"` |
| BE-10-06 | P1 | `generatedBy` | The Super Admin's full name from the session, never from a request parameter |
| BE-10-07 | P1 | Date-range and category filters | Match §5.4 behaviour; `from`/`to` absent → `"All"` in the header, `category` absent → `"ALL"` |
| BE-10-08 | P1 | Export endpoints | Write an `EXPORT_COC_ROSTER` / `EXPORT_FINANCIAL_REPORT` audit row with the filters used |
| BE-10-09 | P1 | `GET /reports/financial` as a sub-admin | 403 |
| BE-10-10 | P1 | `GET /reports/financial` aggregates | Totals by status, by method, and by period tie to the sum of the underlying rows to the cent |
| BE-10-11 | **P1** | Financial totals after a purge | Unchanged (BE-4-70) |
| BE-10-12 | P2 | 11 exports in an hour | 11th returns 429 |

---

## §11 — Sub-admin management API

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-11-01 | P1 | `GET /admin/sub-admins` as a sub-admin | 403 |
| BE-11-02 | P1 | `GET /admin/sub-admins` as the Super Admin | 200; only `SUB_ADMIN` users; no password hashes |
| BE-11-03 | P1 | `POST /admin/sub-admins` valid | 201; user created with `role SUB_ADMIN`, `mustChangePassword true`, `createdByUserId = superAdmin.id`; audit `CREATE_SUB_ADMIN` |
| BE-11-04 | **P1** | The creation response | Contains the temporary password **exactly once**; it is ≥ 24 chars and cryptographically random; a subsequent `GET` never returns it; it appears in no log and no audit payload |
| BE-11-05 | **P1** | Creating a third sub-admin with `MAX_SUB_ADMINS=2` | 409 `Sub-admin limit of 2 reached. Deactivate an existing sub-admin first.` |
| BE-11-06 | P1 | Same after one of the two is deactivated | Succeeds (the limit counts active sub-admins) |
| BE-11-07 | P1 | Duplicate username, differing only by case | 409 — the `users_username_lower_key` index holds |
| BE-11-08 | P1 | Duplicate email, differing only by case | 409 |
| BE-11-09 | **P1** | Attempt to create a user with `role: 'SUPER_ADMIN'` through the API | Rejected — the role is forced to `SUB_ADMIN` server-side and the unique index is the backstop |
| BE-11-10 | **P1** | Deactivate a sub-admin who has 2 active sessions | `isActive false`, `deactivatedAt` set, **both sessions revoked in the same transaction**; their next request is 401; audit `DEACTIVATE_SUB_ADMIN` |
| BE-11-11 | P1 | Reactivate | `isActive true`, `deactivatedAt null`, `failedLoginCount` and `lockedUntil` reset; audit written |
| BE-11-12 | P1 | Reset a sub-admin's password | New temp password returned once; `mustChangePassword true`; all their sessions revoked; the old password no longer works |
| BE-11-13 | **P1** | Super Admin attempts to deactivate themselves | 400 `The Super Administrator account cannot be deactivated or removed.` |
| BE-11-14 | P1 | Super Admin attempts to delete themselves or change their own role | Rejected with the same message |
| BE-11-15 | P1 | Delete a sub-admin with **no** recorded payments and **no** created students | Hard delete permitted; audit `DELETE_SUB_ADMIN` written and **retained** |
| BE-11-16 | **P1** | Delete a sub-admin who **has** recorded payments | Soft-deleted/deactivated instead; foreign keys intact; their payments and audit rows still readable with `actorName` preserved |
| BE-11-17 | P1 | A deleted/deactivated sub-admin's audit history | Still queryable; actor name still displays |
| BE-11-18 | P1 | `PATCH /admin/sub-admins/:unknown` | 404 |
| BE-11-19 | P1 | Weak password supplied for a new sub-admin (if the API allows one) | Rejected by the policy |

---

## §12 — Audit log API and append-only guarantee

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-12-01 | P1 | `GET /admin/audit-logs` as a sub-admin | 403 with the exact message from BE-5-92 |
| BE-12-02 | P1 | As the Super Admin | 200 paginated, newest first |
| BE-12-03 | P1 | Filters: `actionType`, `entityAffected`, `userId`, `from`, `to` | Each applied; combinations AND together |
| BE-12-04 | **P1** | `UPDATE audit_logs SET action_type='X'` in raw SQL | No row changes — the `audit_logs_no_update` rule holds |
| BE-12-05 | **P1** | `DELETE FROM audit_logs` in raw SQL | No row deleted — `audit_logs_no_delete` holds |
| BE-12-06 | P1 | No API path exists that updates or deletes an audit row | Verified by route inspection and by the absence of any such service method |
| BE-12-07 | **P1** | Audit-row count before and after one full lifecycle (register → pay → verify → COC → purge) | Exactly one row per mutation, in the right order, with the right actors |
| BE-12-08 | **P1** | Mutation where the audit insert is made to fail | The whole mutation rolls back — no silent, unaudited state change |
| BE-12-09 | P1 | Every audit row | Has `userId` (or `null` for system), `actorName`, `ipAddress`, `userAgent`, `requestId`, `createdAt` |
| BE-12-10 | **P1** | Scan every audit payload produced by the suite | No password, no password hash, no session token, no file blob |
| BE-12-11 | P1 | `payload` of a student edit | Contains before/after values for each changed field |
| BE-12-12 | P2 | 100,000 audit rows, page 1 | < 300 ms; `EXPLAIN` shows the `createdAt` index |

---

## §13 — Payment proof upload and storage

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-13-01 | P1 | Upload a valid JPEG, PNG, WebP, PDF | Each accepted (four cases); stored; metadata correct |
| BE-13-02 | **P1** | A Windows `.exe` renamed to `receipt.png` with `Content-Type: image/png` | Rejected on magic bytes with a clear validation error; nothing written to storage or the DB |
| BE-13-03 | **P1** | An SVG containing `<script>` uploaded as an image | Rejected — SVG is not an accepted type |
| BE-13-04 | P1 | A 6 MB file with `MAX_PROOF_SIZE_MB=5` | 400 naming the limit |
| BE-13-05 | P1 | A 0-byte file | Rejected |
| BE-13-06 | P1 | A 4th proof on a payment with `MAX_PROOFS_PER_PAYMENT=3` | 400 naming the limit |
| BE-13-07 | **P1** | A JPEG carrying GPS EXIF data | Stored object contains no EXIF — `sharp` stripped it |
| BE-13-08 | P1 | A 4000 px image | Longest edge capped at 2000 px; `fileSize` reflects the stored object, not the upload |
| BE-13-09 | P1 | Stored metadata | `fileSize` = real byte length, `fileType` = sniffed type, `checksumSha256` = sha256 of the stored object, `uploadedBy` = the actor |
| BE-13-10 | **P1** | The same image bytes uploaded against a **different** payment | 409 `This exact proof image is already attached to payment X. Verify you are not re-using a receipt.` |
| BE-13-11 | P1 | The same bytes re-uploaded to the **same** payment | Permitted or rejected per the chosen rule — assert it explicitly |
| BE-13-12 | **P1** | DB transaction forced to fail after a successful storage write | The stored object is deleted — no orphan in storage |
| BE-13-13 | **P1** | Storage provider forced to fail | The transaction rolls back — no orphan row in the DB |
| BE-13-14 | **P1** | Storage provider unreachable, payment recorded without a proof | Payment succeeds; the response tells the caller the proof could not be attached (money is never blocked by an image) |
| BE-13-15 | P1 | `GET /payments/:id/proofs/:proofId` unauthenticated | 401 |
| BE-13-16 | **P1** | As `subAdminB`, for a proof on a payment recorded by `subAdminA` | 403 |
| BE-13-17 | P1 | As `subAdminA`, for their own payment's proof | 200; correct `Content-Type`; `Cache-Control: private, no-store`; `X-Content-Type-Options: nosniff` |
| BE-13-18 | P1 | As the Super Admin, for any proof | 200 |
| BE-13-19 | P1 | Each successful retrieval | Writes a `VIEW_PROOF` audit row |
| BE-13-20 | **P1** | Path-traversal attempt (`proofId = ../../etc/passwd`, encoded variants) | 400/404; no filesystem read outside the storage root |
| BE-13-21 | **P1** | Filesystem scan of `public/` | No uploaded proof is present anywhere under `public/` |
| BE-13-22 | P1 | No API response anywhere | Contains an absolute filesystem path or a raw `storageKey` |
| BE-13-23 | P2 | 21 uploads in an hour by one user | 21st returns 429 |
| BE-13-24 | P1 | `LocalDiskProvider` and `S3Provider` | Both pass the identical `StorageProvider` contract suite (`put`/`get`/`delete`/`exists`) |

---

## §14 — Concurrency and data integrity

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-14-01 | **P1** | 10 parallel student registrations | 10 students; 10 **distinct, gap-free** codes; no duplicate-key error |
| BE-14-02 | **P1** | 20 parallel payment records | 20 distinct `paymentId`s and 20 distinct `receiptNumber`s |
| BE-14-03 | **P1** | Two parallel payments with the **same** transaction number | Exactly one succeeds; the other gets a 409 (the Prisma `P2002` race is translated, not surfaced raw) |
| BE-14-04 | **P1** | Two parallel verifies of the same payment | BE-5-42 |
| BE-14-05 | **P1** | Parallel verify + reject on the same payment | Exactly one wins; the loser gets a 422; the state is consistent |
| BE-14-06 | P1 | Parallel edits to the same student | Last write wins without data corruption; both audited |
| BE-14-07 | P1 | Parallel purge + verify involving the same student | No crash; a consistent final state; payments retained |
| BE-14-08 | **P1** | Ledger reconciliation after a randomised 200-operation run | For every student: `remaining == max(0, totalFee − Σ verified)`, exactly, for all students |
| BE-14-09 | P1 | `SELECT count(*)` on every table after a forced mid-transaction failure | Matches the pre-transaction counts exactly |
| BE-14-10 | P1 | Every DB constraint from Section 4.3 | Proven by a direct SQL statement that the constraint rejects (one test per constraint) |
| BE-14-11 | P2 | Connection-pool exhaustion under 100 concurrent requests | Requests queue and complete, or fail cleanly with a 503; no deadlock, no hang |

---

## §15 — Security regression suite (one test per legacy hole)

Each row maps to Appendix A of `MASTER_PROMPT.md`. **All P1. None may be skipped or softened.**

| ID | Legacy hole | Test |
|---|---|---|
| BE-15-01 | #1 actor fallback to `allUsers[1]` | Unauthenticated writes to every mutating route → 401, zero rows written anywhere |
| BE-15-02 | #2 header impersonation | `x-user-id` / `x-user-role` have no effect in any combination (BE-7-01/02) |
| BE-15-03 | #3 unauthenticated writes | Covered by BE-7-04 |
| BE-15-04 | #4 public reads | Covered by BE-7-05 |
| BE-15-05 | #5 passwordless login + `token-{username}` | Covered by BE-6-12 and BE-7-03 |
| BE-15-06 | #6 committed default credentials | `grep -rn` over the repo finds no `solana2026`, no `$2b$10$wK1`, and no password in `prisma/seed.ts`; CI fails if any appears |
| BE-15-07 | #7 localStorage database | No server code references `localStorage`; no `StorageContext`; `grep` for `solana_machinery_db_v3` returns nothing |
| BE-15-08 | #8 cascade delete of payments | Covered by BE-4-72 |
| BE-15-09 | #9 missing `totalFee` column | Column exists, is `NOT NULL`, and `> 0` is enforced |
| BE-15-10 | #10 non-atomic sequences | Covered by BE-14-01/02 |
| BE-15-11 | #11 `Date.now()` ids | All ids are v4 UUIDs; `grep` finds no `` `pay-${ `` or `` `stu-${ `` template |
| BE-15-12 | #12 fabricated proof metadata | Covered by BE-13-09; `grep` finds no literal `320000` |
| BE-15-13 | #13 float money | `grep` finds no `Number(paidAmount)` or `Number(totalFee)`; BE-2-09 proves exactness |
| BE-15-14 | #16 reset-seed in production | Covered by BE-7-15 |
| BE-15-15 | secrets in the client bundle | Build, then grep `.next/static/**` for `DATABASE_URL`, `SESSION_SECRET`, `PrismaClient`, `argon2` → no matches |
| BE-15-16 | security headers | Every HTML response carries CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` |
| BE-15-17 | error leakage | Force a DB error: the response has a generic message + `requestId`; the stack is in the log only, never in the body |
| BE-15-18 | CSV formula injection | Export a student whose name is `=cmd|'/c calc'!A1`; the cell is neutralised by the guard |
| BE-15-19 | dependency audit | `npm audit --audit-level=high` exits 0 |
| BE-15-20 | `server-only` boundary | Importing anything from `src/infrastructure/**` into a client component fails the build |

---

## §16 — Performance and database health

| ID | Pri | Case | Expected |
|---|---|---|---|
| BE-16-01 | P2 | Seed 10,000 students / 40,000 payments / 100,000 audit rows | Fixture generator exists and runs in < 60 s |
| BE-16-02 | P2 | Students list page 1 at that scale | < 300 ms |
| BE-16-03 | P2 | Search by name at that scale | < 300 ms; `EXPLAIN` shows the `pg_trgm` index, not a sequential scan |
| BE-16-04 | P2 | `GET /stats` at that scale | < 500 ms; SQL aggregates, not row loading |
| BE-16-05 | **P1** | Query count per request, logged | No N+1: the students list issues a bounded number of queries regardless of page size |
| BE-16-06 | P2 | Every index declared in the schema | Confirmed present via `pg_indexes` and used by `EXPLAIN` for its intended query |
| BE-16-07 | P2 | Memory during the large list request | No unbounded accumulation; the response is streamed or paged |

---

## Coverage and exit criteria

- `src/domain/**` ≥ 95% lines and branches.
- `src/application/**` ≥ 90%.
- `src/server/**` and `src/infrastructure/security/**` ≥ 90%.
- Overall ≥ 80%.
- Every P1 case passes. Zero `.skip`, zero `.todo`, zero `only` left in the suite.
- `npm run test:integration` passes against a **freshly migrated** database, repeatedly, in any order (run with `--sequence.shuffle` to prove isolation).
- Every error message quoted in this document is asserted by at least one test.
