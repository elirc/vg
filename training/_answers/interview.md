# SEALED: model answers to interview/TECHNICAL_QUESTIONS.md

1. **BigInt 500.** The service returns a Prisma row with BigInt columns (`totalGrossMinor`, …). `withRoute` calls `NextResponse.json({ok, data})`
   (`src/lib/api.js:56`), and `JSON.stringify` throws `TypeError: Do not know how to serialize a BigInt`. The throw lands in the same try/catch,
   so `toErrorResponse` returns 500 after the transaction has committed. Convert at **one** boundary: either DTO mappers in the service layer
   (minor units as strings) or a replacer in `withRoute`. DTOs are better because they also stop over-exposing columns. Pinned in the
   characterization suite (`JSON.stringify(result)` throws).
2. **`db` inside `tx`.** (a) Those reads run on *other* pooled connections, outside the transaction's snapshot, and can't see its uncommitted writes.
   (b) The interactive transaction stays open across 2×N sequential round trips, so it hits Prisma's 5 s default timeout ("Transaction not found")
   and holds row locks the whole time. Restructure: preload current comp for all employees and YTD sums with one `groupBy`, compute in memory,
   then write in batches (or one `createMany`/upsert per chunk) inside a short transaction. Or make the run a job that processes chunks idempotently.
3. **PDF inside tx.** After rollback, PDFs for items 1-149 exist on one server's disk, every item is back to APPROVED, the run is back to its
   prior status, and no notifications were sent. Retrying overwrites the files (same `item.id` name), which is idempotent by luck. Design: commit
   "PAID + payslip pending" first, then generate payslips from an outbox/job keyed by item id, stored in object storage with
   `payslipUrl` set only after upload. Or generate first into a staging key, and commit status + URL together. Either way, the side effect sits outside the DB transaction.
4. **Future-dated raise.** `addCompensationRecord` sets the old row `isCurrent=false` and the new (effective 1 March) row `isCurrent=true` right away.
   For February, `loadCurrentCompensation` wants `isCurrent AND effectiveDate <= 2026-02-28`: zero rows, so the item is FAILED with $0 and the run
   still goes to PENDING_APPROVAL. Fix: drop `isCurrent` as stored truth and query effective-dated history
   (`effectiveDate <= periodEnd ORDER BY effectiveDate DESC LIMIT 1`), with a unique `(employeeId, effectiveDate)`. That's a bitemporal-lite model.
5. `+` is overloaded: if either operand's `valueOf()` gives a string, it concatenates, and `Decimal.valueOf()` returns a string. `-` is numeric only,
   so it coerces. Other risky spots: `decideLeaveRequest` (currently shielded by `toDecimal`), the `/leave` page's `totalDays` and `accrualRate` props,
   and `accrualRate`/`carryOverLimitDays` if accrual is ever built. (`report.service.js` sums `BigInt` totals with `Number(...)`,
   a different trap: silent precision loss above 2^53.) TS or `Decimal.plus()` prevents it.
6. **Which runs:** `loadYtd` counts `CALCULATED` items (`payroll.service.js:114-116`), so unapproved or abandoned runs count, and so do
   re-calculated drafts in other runs of the same year. **Time:** `new Date(periodStart.getFullYear(), 0, 1)` uses the server's local time zone.
   West of UTC, a 1 January UTC period start is still the previous year, so the window covers all of last year. Use UTC (`Date.UTC(y,0,1)` with `getUTCFullYear`).
7. **Concurrent approve.** Both requests read the request as PENDING *outside* the transaction (`leave.service.js:221-235`). Both read the same balance,
   both compute `usedDays += totalDays` in JS, and both write. Last write wins, so `usedDays` is incremented once but both requests are APPROVED (or
   incremented twice, depending on interleaving). Fix: a conditional state transition `updateMany({ where: { id, status: "PENDING" }, data: {...} })`
   and check `count === 1`, plus atomic `{ increment }` / `{ decrement }` on the balance. See curriculum 03.
8. **Outbox worker.** (a) Two workers `findMany` the same PENDING rows and both process them (no `FOR UPDATE SKIP LOCKED` or conditional claim).
   (b) A crash after marking PROCESSING strands the event forever (no lease/timeout). (c) FAILED is never selected again, so no retry, and
   DEAD_LETTER is unreachable. Also, "processing" is a fake: it writes `IntegrationLog SUCCESS`. Done means: an atomic claim with a lease, retry with
   backoff over FAILED, an idempotent consumer keyed on event id, and a real side effect. See curriculum 01.
9. **BOLA.** An Org A admin calls `POST /api/contracts` with Org B's `employeeId`. `createContract` does `findUnique({ id })` with no org filter
   (`contract.service.js:155`) and renders B's employee into A's contract. Helper: `loadScoped(model, id, organizationId)` that queries
   `findFirst({ where: { id, organizationId } })` and throws 404. Use it for every caller-supplied id, and enforce it with a lint/grep rule banning bare `findUnique({ where: { id: payload.` in services.
10. **Before anything:** a characterization suite on payroll (`review/CHARACTERIZATION_PAYROLL.md`) running in CI. Then fix the **500s** first: small,
    user-visible, and they cause retries that turn the missing guards into double-processing. Next the **state guards** (409s; these flip `BUG?` pins on purpose).
    Then the **transaction timeout** (a restructure, but it blocks any real customer). **Float money** comes last, because it changes numbers:
    it needs a product/finance decision on the rounding rule and a reconciliation of past runs, and each changed cent shows up as a pinned test flipping.
