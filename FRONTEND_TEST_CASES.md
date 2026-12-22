# FRONTEND TEST CASES — Solana Machinery Rentals & License Center

Companion to `MASTER_PROMPT.md`. Section numbers are referenced by the phase gates in Section 17 of that document.

**Tooling**

- **E2E:** Playwright — Chromium, plus one WebKit pass for the receipt/print paths. Run against a real app and a real test database seeded per spec.
- **Component:** Vitest + React Testing Library for forms, dialogs, formatters, and the `<Can>` guard.
- **Accessibility:** `@axe-core/playwright` on every route, in both role contexts.
- **Visual:** Playwright screenshot comparison on the dashboard, students list, receipt, and COC roster print view.

**Conventions**

- ID format: `FE-<section>-<nn>`. `P1` = phase gate blocker. `P2` = before Phase 8. `P3` = optional.
- Selectors use `data-testid` or accessible roles/names. **Never** CSS classes — the styling will change and the tests must not.
- Two authenticated storage states, built once in `global-setup`: `super.json` and `sub.json`. Every test declares which it uses.
- **A test that asserts a control is hidden for a role must have a paired backend assertion that the same operation is rejected server-side.** UI hiding is never the security boundary; `BACKEND_TEST_CASES.md` §7 holds those pairs.
- Money assertions match the full formatted string, e.g. `ETB 45,000.00`.
- No `waitForTimeout`. Wait on roles, text, or network idle.

---

## §1 — Authentication and session UX

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-1-01 | P1 | Visit `/` with no session | Redirected to `/login?next=/` |
| FE-1-02 | P1 | Visit `/audit` with no session | Redirected to `/login?next=/audit` |
| FE-1-03 | P1 | Login page content | Centre name and branding, username and password fields with visible labels, a submit button, no sign-up link, no "forgot password" link (there is no email flow), no demo credentials printed anywhere |
| FE-1-04 | P1 | Submit empty form | Inline field errors; no network request made |
| FE-1-05 | P1 | Wrong password | A single generic error (`Invalid username or password.`) rendered near the form; the password field is cleared; focus returns to it; the username is retained |
| FE-1-06 | P1 | Unknown username | **Identical** message and UI to FE-1-05 |
| FE-1-07 | P1 | Inactive account | Identical message — no hint that the account exists or is disabled |
| FE-1-08 | P1 | Valid Super Admin login | Lands on `/` (or `next`); the header shows the full name and a `SUPER ADMIN` role pill |
| FE-1-09 | P1 | Valid sub-admin login | Lands on `/`; role pill reads `SUB ADMIN` |
| FE-1-10 | P1 | Password visibility toggle | Toggles between `type=password` and `type=text`; the button's accessible name updates |
| FE-1-11 | P1 | Submit while pending | Button disabled with a spinner; double-submit produces exactly one request |
| FE-1-12 | P1 | 6th attempt after 5 failures | Lockout message naming the wait in minutes; the form is disabled for that period |
| FE-1-13 | **P1** | Login as a user with `mustChangePassword` | Immediately redirected to `/change-password`; **every** attempt to reach another route (direct URL included) returns there; the sidebar is hidden or fully disabled |
| FE-1-14 | P1 | Change-password form | Requires current + new + confirm; mismatch shows an inline error; the policy is displayed as a live checklist that ticks off as rules are met |
| FE-1-15 | P1 | Weak new password | Rejected with the specific unmet rule |
| FE-1-16 | P1 | Successful change | Redirected to `/`; a success toast; the app is fully usable |
| FE-1-17 | P1 | Sign out from the header menu | Session cleared; redirected to `/login`; pressing Back does not restore the authenticated view (no stale cached page) |
| FE-1-18 | **P1** | Super Admin deactivates a sub-admin in another browser context, then that sub-admin clicks anything | Redirected to `/login` with a clear "session ended" message — no blank screen, no silent failure |
| FE-1-19 | P1 | Session expires mid-session, then a mutation is attempted | A clear re-authentication prompt or redirect; the user's unsaved input is not silently discarded without notice |
| FE-1-20 | P1 | Login page with JavaScript disabled | The form still submits (progressive enhancement via Server Action) |
| FE-1-21 | P1 | Browser password-manager autofill | Correct `autocomplete` attributes (`username`, `current-password`, `new-password`) so managers work |
| FE-1-22 | **P1** | Page source and client bundle on every authenticated page | No password hash, no session token, no `DATABASE_URL` |

---

## §2 — Application shell: navigation and role visibility

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-2-01 | P1 | Sidebar as the Super Admin | Groups `OPERATIONS` and `GOVERNANCE & RECORDS`; all items enabled: Dashboard, Active Students, COC Ready, Verification Queue, Financial Reports, COC Roster, Audit Trail |
| FE-2-02 | **P1** | Sidebar as a sub-admin | Restricted items (Financial Reports, COC Roster, Audit Trail, and Settings → Users) are **visible with a lock badge**, not removed, and are not navigable |
| FE-2-03 | P1 | Hovering a locked item | Tooltip naming the required role |
| FE-2-04 | **P1** | Sub-admin navigates directly to `/audit`, `/reports/financial`, `/reports/coc-roster`, `/settings/users` by URL | Each renders the restricted panel: lock icon, "Restricted — Super Administrator only", one sentence naming the capability, and a single "Back to dashboard" action |
| FE-2-05 | **P1** | The restricted panel | Contains **no** "Switch to Super Admin" control anywhere (the legacy escalation button must be gone) |
| FE-2-06 | **P1** | Search the whole shell for an operator/user switcher | Does not exist — no dropdown that changes the acting user, and no "Reset to seed" button in any production build |
| FE-2-07 | P1 | Active nav highlighting | The item matching the current route is highlighted; it updates on navigation and after a page refresh |
| FE-2-08 | P1 | Verification Queue badge | Shows the pending count; hidden at zero; updates after a verify or reject without a manual refresh |
| FE-2-09 | P1 | Header user menu | Full name, username, role pill, Account settings, Sign out |
| FE-2-10 | P1 | Brand click | Navigates to `/` |
| FE-2-11 | P1 | Below `lg` | Sidebar becomes an overlay drawer with a hamburger trigger; a backdrop closes it; Escape closes it; focus is trapped while open and restored on close |
| FE-2-12 | P1 | Selecting a nav item on mobile | Navigates **and** closes the drawer |
| FE-2-13 | P1 | Footer | Centre name, Bole Sub-City Addis Ababa, `Currency: ETB`, `Timezone: Africa/Addis_Ababa (UTC+3)` |
| FE-2-14 | P1 | Keyboard-only traversal of the shell | Every interactive element reachable by Tab in a sensible order, with a visible focus ring; a skip-to-content link is present |
| FE-2-15 | P1 | Fonts | Plus Jakarta Sans applied to UI text and JetBrains Mono to codes and amounts — actually loaded, not a system fallback (assert the computed `font-family`) |
| FE-2-16 | P2 | `prefers-reduced-motion: reduce` | Drawer and page transitions are instant; no animation |

---

## §3 — Dashboard

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-3-01 | P1 | Dashboard as the Super Admin | Stat cards: Total Students, Active, COC Ready, Pending Approvals (count + amount), Total Verified Collected, Total Outstanding Balance |
| FE-3-02 | **P1** | Every figure | Matches `GET /api/v1/stats` for the same fixture exactly, with ETB formatting and monospace right-aligned numerals |
| FE-3-03 | **P1** | Dashboard as a sub-admin | Revenue and outstanding-balance tiles are absent (role-shaped, per the API); operational counts are present; no empty placeholder tiles |
| FE-3-04 | P1 | Pending Approvals card as the Super Admin | Clicking navigates to `/verification` |
| FE-3-05 | P1 | Recent payments list | Newest first; each row shows student name, code, amount, method, status pill, and recorder |
| FE-3-06 | P1 | Clicking a recent payment row's student | Navigates to that student's detail page |
| FE-3-07 | P1 | Revenue trends chart | Renders with the aggregated series; axes labelled; ETB on the value axis |
| FE-3-08 | P1 | Chart accessibility | Has an accessible name and a visually-hidden data table fallback; it is not the only way to read the numbers |
| FE-3-09 | P1 | Dashboard on an empty database | Zeros render as `0` and `ETB 0.00` (never blank, `NaN`, or `undefined`); an empty state invites registering the first trainee |
| FE-3-10 | P1 | "Register trainee" primary action | Opens the registration dialog; available to both roles |
| FE-3-11 | P1 | Initial load | Skeletons matching the final card and chart layout; **no layout shift** when data arrives (assert CLS ≈ 0) |
| FE-3-12 | P1 | Stats endpoint fails | Error state with a retry that works; the rest of the page still renders |
| FE-3-13 | **P1** | After verifying a payment elsewhere, return to the dashboard | Figures reflect the change (revalidation works; no stale cache) |
| FE-3-14 | P1 | A trainee who has overpaid exists | A visible overpayment indicator appears somewhere on the dashboard or the trainee's row |

---

## §4 — Students list

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-4-01 | P1 | `/students?status=ACTIVE` | Only `ACTIVE` trainees; the heading names the roster |
| FE-4-02 | P1 | `/students?status=COC_READY` | Only `COC_READY` trainees |
| FE-4-03 | P1 | Each row | Student code (mono), full name, phone, machinery category, status pill, total fee, verified paid, remaining balance, actions |
| FE-4-04 | **P1** | Money columns | Right-aligned, monospace, `ETB 45,000.00` format; a zero balance is visually distinct from an unpaid one |
| FE-4-05 | P1 | Type `abebe` in search | After debounce the URL becomes `?q=abebe`; results filter; the input keeps focus and the caret position |
| FE-4-06 | **P1** | Search by transaction number | The owning trainee is returned (proves server-side search across payments) |
| FE-4-07 | P1 | Search by receipt number | Same |
| FE-4-08 | P1 | Search by student code and by phone | Both match |
| FE-4-09 | P1 | Clear search | Full list returns; `q` is removed from the URL |
| FE-4-10 | P1 | Category filter | URL updates; results filter |
| FE-4-11 | P1 | Financial-status filter (`FULLY_PAID` / `UNPAID`) | Correct subsets |
| FE-4-12 | P1 | Verification-status filter | Correct subsets |
| FE-4-13 | P1 | Two filters plus a search term | All applied together; a "clear all filters" control appears and works |
| FE-4-14 | **P1** | Reload the page with filters in the URL | State is restored exactly — the view is shareable and bookmarkable |
| FE-4-15 | P1 | Paste a filtered URL into a new tab (same session) | Same results |
| FE-4-16 | P1 | Pagination with 30 trainees | Page 1 shows 25; Next shows 5; the URL carries `page=2`; the control reports `26–30 of 30` |
| FE-4-17 | P1 | Column sorting (name, registered date, balance, status) | Sorts server-side; `aria-sort` set on the active header; the URL carries the sort |
| FE-4-18 | P1 | Click a row | Navigates to `/students/[id]` |
| FE-4-19 | P1 | "Record payment" row action, both roles | Opens the payment dialog for that trainee |
| FE-4-20 | **P1** | Status-change action as a sub-admin | Not rendered (or rendered disabled with a lock tooltip) |
| FE-4-21 | P1 | "Move to COC Ready" as the Super Admin | Confirmation dialog naming the trainee; on confirm, status updates, a toast fires, and the row leaves the ACTIVE roster |
| FE-4-22 | **P1** | Move a trainee with an outstanding balance to COC Ready | A warning dialog stating the exact outstanding amount and requiring explicit acknowledgement; cancelling changes nothing |
| FE-4-23 | P1 | Empty result from a filter | Empty state: icon, "No trainees match these filters", and a "Clear filters" action — not a bare blank table |
| FE-4-24 | P1 | Empty database | Empty state with a "Register the first trainee" action |
| FE-4-25 | P1 | Loading | Skeleton rows matching the real column widths |
| FE-4-26 | P1 | Request failure | Error state with retry; filters are preserved |
| FE-4-27 | P1 | Below `md` | Rows become stacked cards; no horizontal scrolling; actions remain reachable with ≥ 44 px targets |
| FE-4-28 | P2 | 100 rows per page | No visible jank; interaction stays responsive |

---

## §5 — Student detail page

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-5-01 | P1 | `/students/[id]` | Header with full name, student code, status pill, machinery category, license type, program, registration date, and the registering operator |
| FE-5-02 | **P1** | Ledger summary | Total fee, verified paid, **pending (clearly labelled as not yet applied)**, and remaining balance — all ETB-formatted and reconciling to the payment table |
| FE-5-03 | **P1** | A trainee with a pending payment | The remaining balance does **not** include it; the UI states that pending amounts are awaiting Super Admin verification |
| FE-5-04 | P1 | Payment history table | All payments newest first: payment code, receipt number, date, category, method, amount, status pill, recorder, verifier |
| FE-5-05 | P1 | A rejected payment row | Red pill and the rejection reason visible (inline or on expand) |
| FE-5-06 | P1 | Contact details card | Phone, alternative phone, emergency contact, emergency phone; absent values show an em dash, never `undefined` |
| FE-5-07 | P1 | Edit details, both roles | Form opens with the current values prefilled; only the editable fields appear |
| FE-5-08 | **P1** | The edit form | Name, gender, student code, and total fee are **not** editable — not even disabled-but-present inputs that imply they could be |
| FE-5-09 | P1 | Save an invalid phone | Inline error; nothing saved |
| FE-5-10 | P1 | Save a valid change | Success toast; the page reflects the new value without a manual refresh |
| FE-5-11 | **P1** | Change machinery category | The category also updates in the payment history rows on this page |
| FE-5-12 | P1 | Cancel the edit form with unsaved changes | Confirmation before discarding |
| FE-5-13 | P1 | "Record payment" from this page | Dialog opens prefilled with this trainee; on success the ledger and history both update |
| FE-5-14 | **P1** | Status controls as a sub-admin | Absent/locked |
| FE-5-15 | P1 | "View receipt" on a payment | Receipt dialog opens with the correct data |
| FE-5-16 | P1 | "View proof" on a payment with a proof | Proof preview opens and the image/PDF renders from the authenticated endpoint |
| FE-5-17 | P1 | A payment with no proof | The action is absent or clearly marked "no proof attached" |
| FE-5-18 | P1 | `/students/<nonexistent>` | Not-found page with a route back to the roster |
| FE-5-19 | P1 | Navigate by student code in the URL | Resolves to the same page |
| FE-5-20 | P1 | A trainee who has overpaid | An explicit overpayment notice naming the amount; the remaining balance shows `ETB 0.00`, never a negative |
| FE-5-21 | P1 | Page size | The file is split into sub-components; no single component exceeds ~300 lines |

---

## §6 — Register trainee and record payment flows

### 6.1 Register trainee

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-6-01 | P1 | Open the dialog | Step 1 of 2: trainee details. A provisional next student code is shown and **labelled provisional** |
| FE-6-02 | P1 | Submit step 1 empty | Inline errors on every required field; focus moves to the first invalid field |
| FE-6-03 | **P1** | Fill only first and last name | Error on middle name — all three are mandatory |
| FE-6-04 | P1 | Invalid phone (`0912`) | Inline Ethiopian-format error with an example |
| FE-6-05 | P1 | Phone entered as `+251912345678`, `0912345678`, and `0912 345 678` | All accepted |
| FE-6-06 | P1 | `totalFee` = 0 or empty | Inline error |
| FE-6-07 | P1 | `totalFee` typed as `45000` | Displays with thousands separators as the user types; submits as a clean decimal |
| FE-6-08 | P1 | Gender, program, machinery category, license type | Rendered as selects with the correct option sets; no free text where an enum is expected |
| FE-6-09 | P1 | Advance to step 2 | Optional initial-payment section; a clear "skip — no payment yet" path |
| FE-6-10 | P1 | Skip the payment and submit | Trainee created; success toast naming the code and the name; the dialog closes; the roster shows the new trainee |
| FE-6-11 | P1 | Add an initial payment of 20,000 on a 50,000 fee | Trainee + payment created; the **receipt dialog opens automatically** (legacy behaviour — keep it) |
| FE-6-12 | **P1** | The newly registered trainee's row | Remaining balance is the **full** `ETB 50,000.00`; the pending 20,000 is shown separately as pending |
| FE-6-13 | P1 | Initial payment of 60,000 on a 50,000 fee | Inline error quoting both amounts with separators |
| FE-6-14 | P1 | Initial payment missing transaction number / payer name / paid account | Specific inline error for each (three cases) |
| FE-6-15 | **P1** | Initial payment reusing an existing transaction number | Server-side conflict surfaced as a field-level error on the transaction-number input, not only as a toast |
| FE-6-16 | P1 | Attach a proof image | Thumbnail preview before submit; file name and size shown; a remove control works |
| FE-6-17 | P1 | Attach a 6 MB file | Rejected client-side with a clear message naming the limit |
| FE-6-18 | P1 | Attach a `.txt` file | Rejected with the accepted-types list |
| FE-6-19 | P1 | Upload in progress | Progress indicator; the submit button is disabled until it completes |
| FE-6-20 | P1 | Submit while pending | Exactly one trainee created on a double click |
| FE-6-21 | P1 | Server error mid-submit | The dialog stays open with the entered data intact and the error shown; nothing is silently lost |
| FE-6-22 | P1 | Close the dialog with data entered | Confirmation before discarding |
| FE-6-23 | P1 | Escape and the backdrop | Close the dialog (via the same confirmation); focus returns to the trigger |
| FE-6-24 | P1 | Keyboard-only completion of both steps | Fully possible, including the file input and the step navigation |
| FE-6-25 | P1 | Register two trainees in a row | Codes increment; the provisional code shown in the second dialog is the next one |

### 6.2 Record payment

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-6-30 | P1 | Open from a trainee row | Trainee name, code, total fee, and **current remaining balance** shown as read-only context |
| FE-6-31 | **P1** | Enter an amount | A live **projected** balance after verification is shown, explicitly labelled projected/pending — never presented as the current balance |
| FE-6-32 | P1 | Amount 0 or negative or non-numeric | Inline error |
| FE-6-33 | P1 | Amount exceeding the remaining balance | Accepted with a visible overpayment warning naming the excess |
| FE-6-34 | P1 | Payment category select | All four options: First Round, Second Round, Examination, Additional |
| FE-6-35 | P1 | Payment method select | All seven: Cash, Telebirr, CBE, Awash, Dashen, Bank Transfer, Other |
| FE-6-36 | P1 | Choosing a bank method | The paid-account field label/help adapts to ask for the bank account or reference |
| FE-6-37 | P1 | Choosing Telebirr | The paid-account field asks for the sending phone number |
| FE-6-38 | P1 | Blank transaction number / payer name / paid account | Specific inline error for each |
| FE-6-39 | **P1** | Duplicate transaction number | Server conflict surfaced on the transaction-number field, quoting the existing receipt and trainee |
| FE-6-40 | P1 | Payment date | Defaults to today (Addis Ababa); **future dates are not selectable**; a date before registration is rejected with a clear message |
| FE-6-41 | P1 | Successful submit | Payment created as pending; a toast naming the payment code and amount; **the receipt dialog opens**; the trainee's ledger shows the new pending amount and an unchanged remaining balance |
| FE-6-42 | **P1** | The trainee's remaining balance immediately after recording | Unchanged — the UI must not imply the payment has been applied |
| FE-6-43 | P1 | Verification-queue badge | Increments |
| FE-6-44 | P1 | Proof upload | Same behaviours as FE-6-16 to FE-6-19 |
| FE-6-45 | P1 | Storage unavailable | The payment still records; a clear warning says the proof was not attached and offers to retry the upload |
| FE-6-46 | P1 | As the Super Admin | The payment is still created as **pending** — no "verify immediately" shortcut exists in this dialog |

---

## §7 — Verification queue

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-7-01 | P1 | `/verification` as the Super Admin | All pending payments, oldest or newest first per the chosen default, with the order stated in the UI |
| FE-7-02 | P1 | Each card/row | Trainee name and code, amount, method, payer name, paid account, transaction number (mono), payment date, recorder, recorded-at, and a proof thumbnail or a "no proof" marker |
| FE-7-03 | **P1** | As a sub-admin | Their own submitted payments are visible for tracking, but **no Verify and no Reject control is rendered anywhere** |
| FE-7-04 | P1 | Click Verify | Confirmation dialog naming the trainee, the amount, and the resulting balance |
| FE-7-05 | P1 | Confirm Verify | Row leaves the queue; optimistic update then server confirmation; toast naming the payment code, the amount, and the trainee code; the badge decrements |
| FE-7-06 | **P1** | The trainee's balance after verification | Reduced by exactly the verified amount, visible on the student page without a manual refresh |
| FE-7-07 | P1 | Verify fails server-side | The optimistic change is rolled back; the row returns; the error is shown |
| FE-7-08 | P1 | Click Reject | Dialog requiring a reason, with a character counter and a 5–500 bound enforced before submit |
| FE-7-09 | P1 | Submit Reject with a blank reason | Blocked with an inline error |
| FE-7-10 | P1 | Confirm Reject | Row leaves the queue; toast quoting the reason; the payment shows as rejected with the reason on the student page |
| FE-7-11 | **P1** | The trainee's balance after rejection | Completely unchanged |
| FE-7-12 | P1 | Verify a payment already verified in another tab | A clear conflict message; the UI refreshes to the true state rather than showing a stale row |
| FE-7-13 | P1 | View a proof from the queue | Opens in the preview dialog; image and PDF both render; zoom or open-full works |
| FE-7-14 | P1 | Empty queue | Empty state: "No payments awaiting verification", with a calm success tone, not an error tone |
| FE-7-15 | P1 | Queue of 50 pending payments | Paginated or virtualised; remains responsive |
| FE-7-16 | P1 | Keyboard-only verify and reject, including the reason dialog | Fully possible; focus is managed correctly through both dialogs |
| FE-7-17 | **P1** | A Super Admin verifying a payment they recorded themselves | Permitted, with a visible self-verification note on the confirmation dialog and on the payment record |

---

## §8 — Financial reports

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-8-01 | **P1** | `/reports/financial` as a sub-admin | Restricted panel (FE-2-04) |
| FE-8-02 | P1 | As the Super Admin | Period selector, totals, breakdown by method, breakdown by status, trends chart, and a transaction table |
| FE-8-03 | **P1** | Every total | Ties exactly to the sum of the underlying rows, to the cent |
| FE-8-04 | P1 | Change the period | All figures, the chart, and the table update; the URL carries the period |
| FE-8-05 | P1 | Breakdown by method | Telebirr, bank (grouped), and cash totals; percentages sum to 100% |
| FE-8-06 | P1 | Breakdown by status | Verified, pending, and rejected totals, each clearly labelled; rejected is excluded from revenue |
| FE-8-07 | **P1** | After purging a COC batch | Lifetime verified revenue is **unchanged**; the retained payments still appear with their trainee names from the snapshot |
| FE-8-08 | P1 | Export CSV | Downloads; opens cleanly in a spreadsheet; UTF-8 BOM present; headers correct; amounts numeric |
| FE-8-09 | **P1** | A trainee named `=cmd\|'/c calc'!A1` in the CSV | The cell is neutralised by the formula-injection guard |
| FE-8-10 | P1 | Export PDF | Downloads; carries the centre name, the period, the generating user, and the generation timestamp |
| FE-8-11 | P1 | Export with an empty result set | Either disabled with an explanation or produces a valid empty report — never a crash or a corrupt file |
| FE-8-12 | P1 | Each export | Writes an audit row visible in `/audit` |
| FE-8-13 | P1 | Loading | Skeletons for the cards, the chart, and the table |
| FE-8-14 | P1 | Below `md` | Charts and tables reflow; no horizontal scroll |
| FE-8-15 | P2 | 40,000 payments in the period | Renders within 3 s; aggregation happened server-side (no large payload transferred — assert the response size) |

---

## §9 — COC roster and purge

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-9-01 | **P1** | `/reports/coc-roster` as a sub-admin | Restricted panel |
| FE-9-02 | P1 | As the Super Admin | Date-range and category filters, the candidate list, a candidate count, Download PDF, and the purge action |
| FE-9-03 | P1 | The candidate list | Only `COC_READY` trainees with a transition date |
| FE-9-04 | P1 | Date-range filter on the transition date | Filters correctly; boundary dates are inclusive |
| FE-9-05 | P1 | `fromDate` after `toDate` | Inline validation error; no request made |
| FE-9-06 | P1 | Category filter, including `ALL` | Filters correctly |
| FE-9-07 | **P1** | Download PDF | Opens/downloads an A4 portrait PDF whose header shows `Solana Machinery Rentals and License Center`, `Official Candidate Roster - COC Ready Evaluation`, the generation timestamp, the Super Admin's name, the filter range, the category filter, and the candidate count |
| FE-9-08 | P1 | A roster of 60 candidates | Multi-page PDF with repeating headers and page numbers; no row clipped or lost at a page break |
| FE-9-09 | P1 | PDF with zero candidates | Either blocked with an explanation or a valid PDF stating no candidates — never a corrupt file |
| FE-9-10 | P1 | Select candidates for purge | Checkbox selection with a select-all; the selected count is displayed; the purge action is disabled at zero selected |
| FE-9-11 | **P1** | Click Purge | A destructive dialog listing the selected trainees by name and code, stating plainly that trainee records will be removed and **payment history permanently retained**, and requiring the word `PURGE` to be typed before the confirm button enables |
| FE-9-12 | P1 | Type the wrong phrase | Confirm stays disabled |
| FE-9-13 | P1 | Cancel the purge | Nothing changes |
| FE-9-14 | P1 | Confirm the purge | Trainees leave the roster; a toast names the count and states that payment records were retained |
| FE-9-15 | **P1** | After the purge, open `/reports/financial` | The purged trainees' payments are still listed, with their names and categories rendered from the snapshot |
| FE-9-16 | **P1** | After the purge, open a retained payment's receipt | Renders fully with the trainee's name, code, and category — no blanks, no `undefined` |
| FE-9-17 | P1 | After the purge, dashboard counts | Total and COC-ready counts drop; verified revenue is unchanged |
| FE-9-18 | P1 | Audit trail after the purge | A `PURGE_COC_STUDENTS` row with the batch id, the count, and the retained-payments count |
| FE-9-19 | P1 | Loading and empty states | Skeleton while loading; "No COC-ready candidates in this range" when empty |

---

## §10 — Audit trail

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-10-01 | **P1** | `/audit` as a sub-admin | Restricted panel |
| FE-10-02 | P1 | As the Super Admin | Paginated log, newest first |
| FE-10-03 | P1 | Each row | Timestamp (Addis Ababa, with the timezone indicated), actor name, action type, entity, entity id, and an expand control |
| FE-10-04 | P1 | Expand a row | The payload rendered readably (formatted JSON or a key/value list), plus IP, user agent, and request id |
| FE-10-05 | P1 | Filter by action type | Correct subset; the URL carries the filter |
| FE-10-06 | P1 | Filter by date range, by entity, and by actor | Each works; combinations AND together |
| FE-10-07 | **P1** | Complete one full lifecycle, then open the audit trail | Every step is present in order: `LOGIN_SUCCESS`, `REGISTER_STUDENT`, `RECORD_PAYMENT`, `VERIFY_PAYMENT`, `MOVE_TO_COC_READY`, `EXPORT_COC_ROSTER`, `PURGE_COC_STUDENTS` — with the correct actor on each |
| FE-10-08 | **P1** | Scan every visible payload | No password, no hash, no session token |
| FE-10-09 | **P1** | The audit view | Offers **no** edit and **no** delete control for any row |
| FE-10-10 | P1 | A row whose actor was later deleted | The actor name still displays (from `actorName`), not "Unknown" or blank |
| FE-10-11 | P1 | Export the audit log to CSV | Works; formula-injection guard applied; an `EXPORT` audit row is written |
| FE-10-12 | P1 | 100,000 rows | Page 1 loads promptly; pagination works; no attempt to render all rows |
| FE-10-13 | P1 | Action-type labels | Human-readable (`Payment verified`, not `VERIFY_PAYMENT`), while the raw code remains available on expand |

---

## §11 — Sub-admin management and account settings

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-11-01 | **P1** | `/settings/users` as a sub-admin | Restricted panel |
| FE-11-02 | P1 | As the Super Admin | The Super Admin's own account (clearly marked, with no destructive controls) and the list of sub-admins with name, username, email, status, created date, created-by, and last login |
| FE-11-03 | P1 | Create sub-admin form | Full name, username, email; inline validation on each; no role selector (the role is fixed to sub-admin) |
| FE-11-04 | **P1** | Successful creation | A one-time dialog showing the temporary password with a copy button and an explicit warning that it will not be shown again; dismissing it does not reveal it anywhere else |
| FE-11-05 | **P1** | Reopen the user list after creating | The temporary password is nowhere on the page or in the DOM |
| FE-11-06 | **P1** | Create a third sub-admin with the limit at 2 | Blocked with a clear message about the limit and what to do instead; the create button is disabled with an explanatory tooltip once the limit is reached |
| FE-11-07 | P1 | Duplicate username or email | Field-level error |
| FE-11-08 | P1 | Deactivate a sub-admin | Confirmation naming the user and stating they will be signed out immediately; on confirm the status changes and a toast fires |
| FE-11-09 | **P1** | In a second browser context, the deactivated sub-admin clicks anything | Redirected to login with a clear message (pairs with FE-1-18) |
| FE-11-10 | P1 | Reactivate | Status returns to active; the user can sign in again |
| FE-11-11 | P1 | Reset a sub-admin's password | One-time temporary password dialog; a note that their sessions were ended; the old password no longer works |
| FE-11-12 | **P1** | The Super Admin's own row | No deactivate, no delete, no role change — and no disabled-looking control that implies it is possible |
| FE-11-13 | P1 | Delete a sub-admin with recorded payments | The UI explains that the account will be deactivated rather than deleted, to preserve the financial audit trail |
| FE-11-14 | P1 | Every user-management action | Appears in `/audit` with the correct action type |
| FE-11-15 | P1 | `/settings/account`, both roles | Own name, username, email, role, last login; a change-password form |
| FE-11-16 | P1 | Change own password with the wrong current password | Inline error |
| FE-11-17 | P1 | Change own password successfully | Toast; a note that other sessions were signed out; the current session continues working |
| FE-11-18 | P1 | "Sign out everywhere" | All other sessions end; the current one continues |
| FE-11-19 | P1 | The newly created sub-admin signs in with the temporary password | Forced to `/change-password` (pairs with FE-1-13); after changing, full sub-admin access works |

---

## §12 — Receipts, proofs, and printing

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-12-01 | P1 | Receipt dialog content | Centre name and address, receipt number (mono), payment code, date, trainee name and code, machinery category, category and method, amount in figures, remaining balance, payer name, paid account, transaction number, recorder, and the verification status |
| FE-12-02 | **P1** | A pending payment's receipt | Clearly marked as pending verification — it must not read like a cleared receipt |
| FE-12-03 | P1 | A verified payment's receipt | Shows the verifier and the verification timestamp |
| FE-12-04 | **P1** | Print the receipt (`window.print` / Playwright PDF) | A4 portrait; sidebar, header, footer, and dialog chrome all hidden (`no-print`); the receipt fits one page; no content clipped |
| FE-12-05 | P1 | Print preview styling | Black on white, borders visible, monospace codes legible; no dark backgrounds wasting toner |
| FE-12-06 | **P1** | A receipt for a payment whose trainee was purged | Renders fully from the snapshot |
| FE-12-07 | P1 | Receipt as a sub-admin | Available — `PRINT_INDIVIDUAL_RECEIPT` is granted to both roles |
| FE-12-08 | P1 | Close the receipt dialog | Escape and the close button both work; focus returns to the trigger |
| FE-12-09 | P1 | Proof preview with a JPEG/PNG/WebP | Renders; the image is fetched from the authenticated endpoint, not a data URL or a public path |
| FE-12-10 | P1 | Proof preview with a PDF | Renders in an embedded viewer or offers a download; never a broken frame |
| FE-12-11 | P1 | Proof fails to load | A clear error inside the dialog with a retry; no infinite spinner |
| FE-12-12 | **P1** | Inspect the DOM and the network tab for a proof | The URL is the authenticated API route; no absolute filesystem path and no `storageKey` is exposed |
| FE-12-13 | **P1** | As `subAdminB`, attempt a direct proof URL for `subAdminA`'s payment | Access denied in the UI (pairs with the 403 in BE-13-16) |
| FE-12-14 | P1 | Multiple proofs on one payment | All reachable, with navigation between them |
| FE-12-15 | P1 | COC roster print view | Matches the legacy jsPDF layout on A4; column alignment intact; multi-page headers repeat |

---

## §13 — Responsive behaviour

Run the core journeys at 360×640, 768×1024, 1024×768, and 1440×900.

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-13-01 | P1 | Every route at 360 px | No horizontal scrolling of the page body; no content clipped or overlapping |
| FE-13-02 | P1 | Tables at 360 px | Stacked cards with labelled fields, not a shrunken grid |
| FE-13-03 | P1 | Dialogs at 360 px | Full-screen or near-full-screen; all fields reachable; the submit button is not pushed below the fold without scrolling |
| FE-13-04 | P1 | The virtual keyboard opening on a form field | The focused field stays visible |
| FE-13-05 | P1 | Touch targets on mobile | ≥ 44×44 px for every interactive element |
| FE-13-06 | P1 | Charts at 360 px | Readable, or replaced by the tabular fallback |
| FE-13-07 | P1 | Sidebar drawer on mobile | Opens, closes on backdrop, closes on Escape, closes after navigation |
| FE-13-08 | P1 | 1440 px | Content is max-width constrained and centred; no 2,000 px-wide text lines |
| FE-13-09 | P2 | Browser zoom at 200% | Layout holds; no overlap; everything still operable |
| FE-13-10 | P2 | Landscape on a short viewport (640×360) | Dialogs scroll rather than trapping content off-screen |

---

## §14 — Accessibility

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-14-01 | **P1** | `axe` on every route, as both roles | Zero serious or critical violations |
| FE-14-02 | P1 | Every form input | A programmatically associated label; errors linked via `aria-describedby`; `aria-invalid` on invalid fields |
| FE-14-03 | P1 | Every page | Exactly one `h1`; a logical heading order with no skipped levels |
| FE-14-04 | P1 | Landmarks | `nav`, `main`, `header`, `footer` present and unique where required |
| FE-14-05 | **P1** | Every dialog | `role="dialog"`, `aria-modal="true"`, an accessible name, focus moved in on open, focus trapped, Escape closes, focus restored to the trigger on close |
| FE-14-06 | P1 | Toast region | `aria-live="polite"` for success/info and `assertive` for errors (the legacy code already does this — keep it) |
| FE-14-07 | P1 | Keyboard-only completion of each core journey (register, record payment, verify, reject, purge) | All possible with no mouse |
| FE-14-08 | P1 | Focus indicators | Visible on every focusable element against both light and dark surfaces |
| FE-14-09 | P1 | Colour contrast | ≥ 4.5:1 for body text and ≥ 3:1 for large text and UI borders, including every status pill |
| FE-14-10 | **P1** | Status conveyed by colour | Always accompanied by text or an icon — never colour alone |
| FE-14-11 | P1 | Tables | Proper `th` with `scope`; `aria-sort` on sortable headers; a caption or an accessible name |
| FE-14-12 | P1 | Loading states | Announced to assistive technology (`aria-busy` or a live region), not silent |
| FE-14-13 | P1 | Icon-only buttons | An accessible name via `aria-label` or visually-hidden text |
| FE-14-14 | P1 | `prefers-reduced-motion` | All non-essential animation disabled |
| FE-14-15 | P2 | Screen-reader pass (VoiceOver or NVDA) on the register and verify flows | Every step is comprehensible; no unlabelled controls |

---

## §15 — Loading, empty, and error states

Every list and data surface must have all three. Test each one.

| ID | Pri | Surface | Loading | Empty | Error |
|---|---|---|---|---|---|
| FE-15-01 | P1 | Dashboard | Card + chart skeletons | Zeros + register CTA | Retry, rest of page intact |
| FE-15-02 | P1 | Students list | Skeleton rows | "No trainees match" + clear filters | Retry, filters preserved |
| FE-15-03 | P1 | Student detail | Section skeletons | n/a | Not-found page for an unknown id |
| FE-15-04 | P1 | Payment history | Skeleton rows | "No payments recorded yet" + record CTA | Retry |
| FE-15-05 | P1 | Verification queue | Skeleton cards | "Nothing awaiting verification" | Retry |
| FE-15-06 | P1 | Financial reports | Card/chart/table skeletons | "No payments in this period" | Retry |
| FE-15-07 | P1 | COC roster | Skeleton rows | "No candidates in this range" | Retry |
| FE-15-08 | P1 | Audit trail | Skeleton rows | "No matching entries" | Retry |
| FE-15-09 | P1 | User management | Skeleton rows | "No sub-admins yet" + create CTA | Retry |
| FE-15-10 | **P1** | Skeleton shape on each surface | Matches the real layout's dimensions — measured CLS ≈ 0 when data arrives |
| FE-15-11 | P1 | Offline (`context.setOffline(true)`), then attempt a mutation | A clear offline message; the input is not lost; a retry works once back online |
| FE-15-12 | P1 | A 500 from any endpoint | A friendly message plus the request id for support; no stack trace, no raw SQL, no internal path |
| FE-15-13 | P1 | A 403 surfaced from an unexpected place | The restricted panel or a clear authorisation message — never a blank screen |
| FE-15-14 | P1 | A client-side render error | The route-level `error.tsx` catches it; the shell survives; "Try again" calls `reset()` and recovers |
| FE-15-15 | P1 | An unknown route | `not-found.tsx` with navigation back into the app |
| FE-15-16 | P1 | A slow endpoint (3 s injected delay) | The skeleton persists; no flash of empty state; no duplicate request |
| FE-15-17 | P1 | Every toast | Success is specific and names the entity; errors persist until dismissed and carry the server's message |

---

## §16 — Performance and bundle

| ID | Pri | Case | Expected |
|---|---|---|---|
| FE-16-01 | P2 | Lighthouse on `/` (desktop, production build) | Performance ≥ 90, Accessibility ≥ 90, Best Practices ≥ 90 |
| FE-16-02 | P2 | Lighthouse on `/students` | Same thresholds |
| FE-16-03 | **P2** | Simulated slow 3G (400 kbps, 400 ms RTT) | LCP < 2.5 s on the dashboard — this is the real deployment condition |
| FE-16-04 | P2 | CLS on every route | < 0.1 |
| FE-16-05 | P2 | First-load JS | Within an agreed budget (suggest ≤ 200 KB gzipped for the shell); charts, PDF generation, and the table library are code-split and not in the shell bundle |
| FE-16-06 | **P1** | `jspdf` loading | Only loaded when an export is triggered (dynamic import), never in the initial bundle |
| FE-16-07 | **P1** | Primary data fetching | No `useEffect`-based fetch for any primary data; verified by inspecting the components |
| FE-16-08 | P1 | Fonts | Self-hosted via `next/font` with `display: swap`; no layout shift on load; no render-blocking third-party font request |
| FE-16-09 | P1 | Images | No raster assets for machinery illustrations — inline SVG only, per the original design |
| FE-16-10 | P2 | Navigating between dashboard, students, and verification | Instant-feeling transitions; prefetching in effect; no full page reloads |

---

## §17 — End-to-end role journeys

These are the acceptance journeys. Each runs as a single Playwright spec, start to finish, against a freshly migrated database.

| ID | Pri | Journey | Steps and assertions |
|---|---|---|---|
| FE-17-01 | **P1** | **First-run bootstrap** | Bootstrap script creates the Super Admin → sign in → forced to `/change-password` → change it → land on an empty dashboard → create sub-admin 1 (temp password shown once) → create sub-admin 2 → attempt a third (blocked at the limit) → both new accounts appear in the user list |
| FE-17-02 | **P1** | **Sub-admin full day** | Sign in as sub-admin 1 with the temp password → forced change → register a trainee with no payment → register a second trainee with a 20,000 initial payment and a proof → receipt opens → print it → record a second payment for trainee 1 → edit trainee 1's phone and category → search for trainee 2 by transaction number and find them → confirm the verification badge shows 2 pending → confirm that Financial Reports, COC Roster, Audit Trail, and Settings → Users are all restricted → sign out |
| FE-17-03 | **P1** | **Super Admin verification round** | Sign in as the Super Admin → `/verification` shows both pending payments → view a proof → verify the first (balance drops by exactly that amount) → reject the second with a reason (balance unchanged, reason visible on the student page) → dashboard revenue reflects only the verified amount |
| FE-17-04 | **P1** | **COC lifecycle and purge** | As the Super Admin: verify a trainee's payments to a zero balance → move them to `COC_READY` (no warning, since nothing is outstanding) → attempt to move a second trainee with an outstanding balance (warning names the amount; acknowledge and proceed) → `/reports/coc-roster` lists both → filter by date and category → download the PDF and check the header fields → select both and purge with the typed `PURGE` confirmation → the roster empties → financial reports still list their payments with their names → open one of those receipts and confirm it renders fully → `/audit` contains the whole chain with the right actors |
| FE-17-05 | **P1** | **Privilege-boundary sweep** | As a sub-admin, attempt by direct URL and by crafted request: verify a payment, reject a payment, change a trainee's status, purge, read the audit log, read financial reports, create a user, read another sub-admin's proof → **every one blocked**, each with a comprehensible message, and in each case the backend state is provably unchanged |
| FE-17-06 | **P1** | **Deactivation takes effect immediately** | Sub-admin signed in in context B → the Super Admin deactivates them in context A → the sub-admin's next click in context B lands on `/login` with a session-ended message → their credentials no longer sign in → the Super Admin reactivates and resets the password → they sign in with the new temp password and are forced to change it |
| FE-17-07 | P1 | **Duplicate-transaction defence** | Record a payment with transaction `TX-100` → attempt a second payment with `TX-100` for a different trainee → blocked with a field-level error quoting the existing receipt and trainee → attempt the same during registration of a new trainee → blocked, and **no trainee was created and no sequence number consumed** |
| FE-17-08 | P1 | **Proof-reuse defence** | Upload proof image X on payment A → attempt the same image bytes on payment B → blocked with the re-use warning |
| FE-17-09 | P1 | **Reload and share resilience** | Apply filters, a search term, a sort, and a page on `/students` → reload (state intact) → copy the URL to a new tab in the same session (same view) → open the same URL with no session (redirected to login, then returned to that exact view after signing in) |
| FE-17-10 | P2 | **Ledger reconciliation across the UI** | For a trainee with 6 payments (3 verified, 2 pending, 1 rejected): the student page's ledger, the students-list row, the dashboard totals, and the financial report all agree to the cent and all match `max(0, totalFee − Σ verified)` |

---

## Exit criteria

- Every P1 case passes in Chromium; §12 (receipts and printing) also passes in WebKit.
- Zero `axe` violations at serious or critical level on every route, in both role contexts.
- Lighthouse ≥ 90 for Performance, Accessibility, and Best Practices on the dashboard and the students list.
- Every journey in §17 passes against a freshly migrated database, with no manual setup beyond the bootstrap script.
- No `test.skip`, no `test.only`, and no `waitForTimeout` left in the suite.
- Every "control is hidden for this role" assertion has its paired server-side rejection test in `BACKEND_TEST_CASES.md` §7.
