# SEALED: INC-001 completed run, no payslips

## Root cause
PR #483 (`training/incidents/001-completed-run-no-payslips`, `src/services/payroll.service.js` in `approvePayrollRun`) dropped the
`await` in front of `tx.payrollItem.updateMany(...)` so it could keep the return value for the audit entry.

Prisma query builders return a **lazy `PrismaPromise`**. The query is sent only when something calls `.then()` on it (usually `await`).
Nobody awaits `approvedItems`, so **the UPDATE never reaches the database**:
- no exception, no log line, no rejected promise;
- `approvedItems.count` is `undefined` (it's a promise, not a result). `JSON` drops `undefined` keys, so the audit row stores `{}`.
  That's the clue in the brief.

Verified on this machine against the repo's `@prisma/client` 6.x: an un-awaited `db.payrollItem.updateMany(...)` against an unreachable
database produced no error and no request; awaiting the same object then raised `PrismaClientInitializationError`.
(Not verified here: awaiting it *after* the transaction callback returned would most likely fail, since that transaction is already
closed. Either way, the write never lands inside the approve transaction.)

The run row still becomes `APPROVED`. Then `processPayrollRun` selects items `WHERE status = 'APPROVED'`, finds **zero**, loops over nothing,
and marks the run `COMPLETED` (`payroll.service.js:587-631`).

## Second defect (why it completed instead of failing)
`processPayrollRun` has no guard that it actually paid anyone: no status check on the run (fable A5) and no assertion like
"approved item count > 0" or "every non-FAILED item was paid". A run that pays 0 of 212 people should end `FAILED`
or `PARTIALLY_PAID`, not `COMPLETED`. Silent success on an empty set is the real amplifier.

## Diagnostic path a senior takes
1. **Rule out VG-212.** The 500s have happened on every payroll call since launch (BigInt in `NextResponse.json`, `src/lib/api.js:56`),
   and December worked. They are after-commit serialization errors, so they can't change data. Noise, not cause.
2. **Follow the state, not the logs.** Run is `COMPLETED`, items are `CALCULATED`. Items never became `APPROVED`, so the approve step is
   broken, and process did exactly what its WHERE clause says.
3. **Diff the approve path** in the deploy. Only #483 touches it. The audit row `{}` instead of `{"approvedItemCount": 209}` confirms
   the new code ran, and that `count` wasn't a number.
4. Reproduce: harness test, calculate → approve → count items with status `APPROVED` (0 on the branch, 209 in prod terms).

## Fix
```js
const approvedItems = await tx.payrollItem.updateMany({ ... });
// ...
changes: { approvedItemCount: approvedItems.count },
```
Harden in the same PR: in `processPayrollRun`, require `run.status === "APPROVED"` (409 otherwise). After the loop, if `items.length === 0`,
throw instead of completing.

## Repair
The 3 runs are `COMPLETED` with items `CALCULATED`. Re-running `process` does nothing: no `APPROVED` items, and no state guard, so it
"completes" again and emits a second `payroll.processed` event. Repair explicitly, per run, in one transaction:
`UPDATE "PayrollItem" SET status='APPROVED', "approvedById"=<run.approvedById>, "approvedAt"=<run.approvedAt> WHERE "payrollRunId"=$1 AND status='CALCULATED'`,
set the run back to `APPROVED`, then process it once through the service. Record a manual audit entry. Check the bank-export/ledger side
before paying twice (here nothing was paid, so it's safe).

## Regression test (harness)
The sealed characterization suite already catches it:
`_answers/characterization/payroll.characterization.test.mjs` → "approves the run and flips CALCULATED items only"
(`items.E1.status` stays `CALCULATED` on this branch). A dedicated test:
```js
it("approve flips every CALCULATED item to APPROVED and records the count", async () => {
  const run = await createPayrollRun(f.admin, JAN);
  await calculatePayrollRun(f.admin, run.id);
  await approvePayrollRun(f.admin, run.id);
  expect(await db.payrollItem.count({ where: { payrollRunId: run.id, status: "APPROVED" } })).toBe(3);
  const audit = await db.auditLog.findFirst({ where: { resourceId: run.id, action: "payroll.run.approved" } });
  expect(audit.changes).toEqual({ approvedItemCount: 3 });
});
```

## Guards for the class
- ESLint `@typescript-eslint/no-floating-promises` needs type info. In this plain-JS repo, run `tsc --checkJs` with `// @ts-check` on
  `src/services/*` plus that rule, or at least `require-await` / `no-unused-vars` on the promise variable. TypeScript would also have flagged
  `approvedItems.count` (a property that doesn't exist on `PrismaPromise`). This is fable/03's "the elephant: JS not TS" argument, made concrete.
- Review heuristic: **"a removed `await` is a behaviour change, never a refactor."** Any diff that turns `await x()` into `const y = x()` needs a reason.
- An invariant alarm: completed runs with 0 paid items page on-call (the metric in the brief existed and nobody alerted on it).

## Model postmortem (short)
- **Impact:** 3 orgs, about 600 employees, January pay not released on time. No money moved incorrectly.
- **Trigger:** #483 removed an `await`; Prisma's lazy promise meant the UPDATE never ran.
- **Why it wasn't caught:** no tests on the payroll path; the 500s on every payroll call trained everyone to ignore errors (VG-212 is
  alert fatigue built into the product); `process` treats "nothing to pay" as success.
- **Actions:** fix + regression test; state guards on approve/process; fix VG-212 so a 500 means something again; floating-promise lint;
  alert on `COMPLETED ∧ paid = 0`.
