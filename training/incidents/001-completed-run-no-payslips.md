# INC-001: January payroll shows COMPLETED, but nobody got a payslip

**Branch:** `training/incidents/001-completed-run-no-payslips` (check it out in a worktree; don't switch main)
(If the branch is not in your clone, create it from `main` and apply the diff shown under "Changes deployed" / "Deployed" below; see `training/README.md`.)
**Severity:** SEV-1 (payroll). **Reported:** Fri 2026-01-30 16:40, by Char Co's HR lead through support.

## Symptom (as support passed it on)
> "We approved and processed January payroll an hour ago. The run page says **COMPLETED**, but none of our 212 people can see a
> payslip, and the bank export is empty. December worked fine."

## What on-call sees
Request log for run `cm5run01jan` (Char Co):
```
16:02:11 POST /api/payroll/cm5run01jan/calculate  500  4.1s   (known issue VG-212: payroll endpoints answer 500 even when they succeed)
16:09:47 POST /api/payroll/cm5run01jan/approve    500  0.3s   (VG-212)
16:10:02 POST /api/payroll/cm5run01jan/process    500  0.2s   (VG-212)
```
Audit log for the run (`SELECT action, changes FROM "AuditLog" WHERE "resourceId"='cm5run01jan' ORDER BY "createdAt"`):
```
payroll.run.created     {"periodStart":"2026-01-01T00:00:00.000Z", ...}
payroll.run.calculated  {"totalGrossMinor":"98412250","totalNetMinor":"71930114","totalEmployerCostMinor":"104511019"}
payroll.run.approved    {}
payroll.run.processed   null
```
```
SELECT status, count(*) FROM "PayrollItem" WHERE "payrollRunId"='cm5run01jan' GROUP BY status;
 CALCULATED | 209
 FAILED     |   3
```
Dashboard: "payslips generated per completed run" was ~200 every month in 2025 and is **0** for every run completed since Thursday's deploy (3 orgs affected).

## Changes deployed Thursday
Three PRs went out. Reviewers approved all three as low risk:
- #481 `chore(deps): bump date-fns 4.1.0 -> 4.1.1`
- #482 `fix(ui): capitalise "Pending approval" badge`
- #483 `feat(payroll): record approved item count on payroll.run.approved audit entry`. Its diff:
```diff
@@ export async function approvePayrollRun(user, runId, requestMeta = {}) {
-    await tx.payrollItem.updateMany({
+    const approvedItems = tx.payrollItem.updateMany({
       where: { payrollRunId: runId, status: "CALCULATED" },
       data: { status: "APPROVED", approvedById: user.id, approvedAt: new Date() },
     });
@@
       resourceId: runId,
+      changes: {
+        approvedItemCount: approvedItems.count,
+      },
       ipAddress: requestMeta.ipAddress,
```

## Your job (write it down before you open the answer)
1. Your first three diagnostic steps, and what each one rules in or out. Could VG-212 (the 500s) be the cause?
2. The root cause, stated as a *mechanism*: which line, what the runtime actually does, and why no error was logged.
3. Why did the run end up `COMPLETED` with zero `PAID` items instead of failing? Name the second defect that let this through (`payroll.service.js`).
4. The fix (≤ 5 lines), plus how you repair the 3 affected runs. Is it safe to just re-run `process`?
5. A regression test that would have failed on PR #483. The harness is `training/harness/README.md`.
6. Two review or tooling guards that stop this *class* of bug. Be specific to this repo (plain JS, no tests, no lint config for it).

Sealed answer: `training/_answers/incidents/001-completed-run-no-payslips.md`
