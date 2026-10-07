# SEALED: reference review of Velocity Grid (baseline `99bb8b2`)

This builds on the existing review in `fable/02-bugs-and-security.md` and `fable/03-scope-and-quality.md` (marked **[fable Ax/Bx]**).
Findings marked **[new]** are not in that review. They were found while writing the characterization suite, and those tagged
*pinned* are asserted in `_answers/characterization/payroll.characterization.test.mjs`.
**AI** = typical old-AI-generated smell.

## S1: money, data integrity, security

| # | Finding | Evidence | Why it matters in production |
|---|---|---|---|
| R1 | **Every payroll write answers 500 after committing.** The service returns Prisma rows with BigInt, and `NextResponse.json` throws inside `withRoute`'s try block. [fable A1] *pinned* | `src/lib/api.js:56`, `payroll.service.js:522,566,653` | Users retry "failed" approve/process calls, and with R4 that means double processing. It also trains everyone to ignore 500s (see INC-001). |
| R2 | **Payslip download: path traversal + cross-tenant IDOR.** The file path is built from raw `params.id`, gated only by the `payroll.view` permission. [fable A2] | `src/app/api/documents/payslips/[id]/route.js:6` | Any org's payslip (salary, name) can be read by any payroll viewer. `../` probes the server's filesystem. |
| R3 | **Caller-supplied related IDs are never re-scoped to the tenant** (`employeeId`/`templateId` in contracts, `policyId` in leave, `managerId`). [fable A3] | `contract.service.js:32,155`, `leave.service.js:130-134` | Cross-tenant data is rendered into a contract. Classic BOLA. |
| R4 | **No state-machine guards on payroll.** You can approve a DRAFT, process an unapproved run (→ COMPLETED with nobody paid), and process twice (second `payroll.processed` event). [fable A5] *pinned* | `payroll.service.js:525-568, 570-655` | A double-click or retry on "process" is a double-pay risk once processing moves money. |
| R5 | **[new] A future-dated raise makes the employee unpayable until it takes effect.** `addCompensationRecord` flips the current row to `isCurrent=false` immediately. The payroll reader wants `isCurrent AND effectiveDate <= periodEnd`, so no row matches. *pinned* | `employee.service.js:331-360`, `payroll.service.js:86-99` | HR enters a March raise in January, and the employee gets a FAILED item ($0) in February. The run still says PENDING_APPROVAL (R8). |
| R6 | **[new] YTD includes items from runs that were only CALCULATED, never approved or paid.** *pinned* | `payroll.service.js:114-116` | A test or abandoned January run inflates February's YTD, so the Social Security wage-base cap is reached early and tax is under-withheld. |
| R7 | **[new] YTD year boundary uses the server's local time zone.** `new Date(periodStart.getFullYear(), 0, 1)` | `payroll.service.js:102` | On a host west of UTC, `2026-01-01T00:00Z` is still 2025 locally, so January's YTD window starts 2025-01-01 and pulls in all of last year's pay: the wage cap is "hit" and SS tax is $0. It depends on where it's deployed, which makes it a nightmare to debug. |
| R8 | **Silent money failures.** Missing compensation → FAILED item with zeros, but the run goes to PENDING_APPROVAL anyway. `toMinorUnits(NaN)` → 0. An unknown `calculationType` → 0 tax. `employmentCountry` "us" ≠ "US" → no tax rules, $0 tax. [fable B4/B5] *pinned* | `payroll.service.js:305-337,352`, `money.js:10-12` | Wrong-but-plausible numbers get approved. A crash would be better. **AI** (silent fallback) |
| R9 | **Money computed in floats.** Minor units are converted to major units as floats, multiplied, then rounded. [fable B1] *pinned: 104750 × 6.2% = 6494.5 → 6494 (half-up gives 6495)* | `payroll.service.js:16-73` | Payroll doesn't reconcile to the cent, and regulators and employees notice. |
| R10 | **Leave balance: float read-modify-write, a lost-update race, `totalDays` trusted from the client, and no `endDate >= startDate` check.** [fable B2/B4] | `leave.service.js:140,163,190`; `validators.js:143-150` | Concurrent requests over-book leave, and inverted ranges produce negative days. |
| R11 | **Login ignores `UserStatus`,** so DISABLED/LOCKED users still authenticate. [fable A4] | `auth.service.js:139-146` | Offboarded staff keep access. |
| R12 | **Anyone with `contracts.view` can sign any contract in their org, in any status.** [fable A5/A6] | `contract.service.js:318-340` | E-signature integrity. The signature is legally meaningless. |
| R13 | **Secrets and encryption fail open.** `AUTH_SECRET` falls back to a public string. The "encrypted bank details" column doesn't exist, and `encryptField` is never called. [fable] **AI** (docs claim) | `src/lib/auth.js:10`, `employee.service.js:31`, `src/lib/crypto.js:23` | Forgeable sessions if the env var is missing, and the docs over-promise (`docs/improved-implementation-plan.md` lists field encryption as a safeguard). |

## S2: failure handling, concurrency, operability

| # | Finding | Evidence | Why it matters |
|---|---|---|---|
| R14 | **[new] `calculatePayrollRun` holds an interactive transaction open while doing 2 sequential `db` (non-`tx`) reads per employee.** The reads escape the transaction's snapshot, and the 5 s default timeout is reached with a few hundred employees (seen on this laptop as `Transaction not found`). | `payroll.service.js:295-303,350` | Payroll for a mid-size customer fails outright, or reads data the transaction can't see. The fix is to preload comp/YTD in 2 set-based queries before the transaction. |
| R15 | **[new] Payslip PDFs are written to local disk inside the DB transaction.** On rollback, the files stay. On multiple instances or serverless, the file lives on another box or disappears. | `payroll.service.js:130-167,597-607` | A payslip link 404s on some requests. A side effect happens inside a transaction (see curriculum 01). |
| R16 | **[new] Outbox worker never retries.** It selects only `PENDING`, and failures become `FAILED`, so the "DEAD_LETTER after 10 attempts" branch can never be reached. The claim isn't atomic (`findMany`, then `update`), so two workers double-process, and a crash leaves events in `PROCESSING` forever. **AI** (a fake integration: "processing" just writes `IntegrationLog SUCCESS`) | `src/workers/domain-events-worker.cjs:18-60` | The outbox pattern is claimed in the README but gives no delivery guarantee. |
| R17 | **Notifications sent outside the transaction and duplicated on recalculation** (plus a BullMQ `notification.dispatch` queue with no consumer). [fable] *pinned* | `payroll.service.js:496-520`, `src/lib/queue.js:38-46` | Admins get N "pending approval" notifications, or none if the process dies after commit. |
| R18 | **No idempotency on invoice generation** (the `IdempotencyKey` model is unused; no unique period constraint on `ClientInvoice`). [fable B3] **AI** (schema bigger than the code) | `billing.service.js:33-74`, `prisma/schema.prisma:1096` | A double-click produces two invoices. |
| R19 | **Leave accrual doesn't exist.** A balance created on the first request has `balanceDays: 0`, so every request fails unless someone edits the DB. **AI** (feature listed in the README, not built) | `leave.service.js:150-167`; no accrual code (`grep -rn accru src`) | "Leave management" does not work even in the demo: the seed creates the "Standard PTO" policy but no `LeaveBalance` (`prisma/seed.js:279-299`). |

## S3: tests, maintainability

| # | Finding | Evidence | Why it matters |
|---|---|---|---|
| R20 | **Zero tests, no CI.** Payroll, the riskiest code, is completely unpinned. | no `*.test.*` outside `training/` | Every fix is a gamble. INC-001 and INC-002 both shipped because nothing ran. |
| R21 | **Plain JS over a Prisma schema:** BigInt, Decimal and non-existent fields (`bankAccountEncrypted`) aren't caught. [fable 03] | `jsconfig.json`, `employee.service.js:31` | INC-002's `Decimal + number` and INC-001's `promise.count` are both compile errors in TS. |
| R22 | **About half the schema has no code** (TimeEntry, Benefits, Termination, …). Unused deps (`stripe`, `nodemailer`, `clsx`). [fable 03] **AI** | `prisma/schema.prisma`, `package.json` | Implies features that don't exist, and adds supply-chain surface. |
| R23 | **Unbounded list queries**, and the permission list is duplicated between `permissions.js` and `seed.js`. [fable 03] | `payroll.service.js:172`, `src/lib/permissions.js`, `prisma/seed.js` | Slow pages at scale, and authz drift. |

## Minimum bar for a pass
R1, R2 or R3, R4, one of R5/R6/R7, R8 or R9, R14 or R15, and R20. Finding R5 or R7 (cross-file or time-zone reasoning) is the senior signal.

## Added to `fable/` after this key was written

These are not part of the pass bar above, but a reviewer who finds them deserves credit. Each is described with a fix in
`fable/02-bugs-and-security.md` under the anchor shown.

| # | Finding | Evidence | Why it matters |
|---|---|---|---|
| R24 | **Server pages skip permission checks.** Only `withRoute` checks permissions; pages call services after `requirePageUser()`. [fable A0] | `src/lib/page-auth.js:4-12`, `src/app/(app)/payroll/page.js:6-7` | An `EMPLOYEE` reads payroll, reports and every employee's compensation in the browser while the API answers 403. |
| R25 | **Global tax rules are editable by any tenant admin**, and signup is public. [fable A7] | `prisma/schema.prisma:655-671`, `src/lib/permissions.js:57`, `src/services/tax.service.js:21-48` | A stranger can sign up and change every customer's payroll tax. |
| R26 | **Pay frequency is ignored; the seed and the CSV template use annual-looking amounts with `MONTHLY`.** [fable B6] | `payroll.service.js:340-346`, `prisma/seed.js:251-253`, `src/lib/csv.js:223-225` | The demo pays $120,000 per run. |
| R27 | **The seed upserts on a non-unique field.** [fable B7] | `prisma/seed.js:157-158`, `prisma/schema.prisma:261` | `npm run db:seed` cannot finish on a fresh database, so the documented demo accounts never exist. |
| R28 | **Framework boundary types:** route `params` read synchronously on Next 16, and Prisma `Decimal` passed as client-component props. [fable C1, C2] | `src/lib/api.js:46`, `src/app/(app)/leave/page.js:8-20` | Both need a runtime check; each could break a whole family of routes or a page. |
