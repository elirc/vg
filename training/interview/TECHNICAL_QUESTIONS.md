# Technical questions: Velocity Grid (10)

Answer out loud, then check `training/_answers/interview.md`. Every question is about this repo's code.

1. `POST /api/payroll/:id/approve` commits and then answers 500. Explain the mechanism from `approvePayrollRun` to `src/lib/api.js`.
   Where would you convert DB types to wire types, and why there?
2. `calculatePayrollRun` wraps its loop in `db.$transaction(async (tx) => …)` but calls `loadCurrentCompensation` and `loadYtd` with `db`.
   What are the two separate consequences? How would you restructure it for 2,000 employees?
3. `processPayrollRun` writes a PDF, then updates the item, inside the transaction. The transaction rolls back on item 150 of 200. What
   state are the disk, the DB and the employees in? Design it so that "paid" and "payslip exists" can't disagree.
4. HR enters a raise effective 1 March on 15 January. Walk the February run through `addCompensationRecord` and `loadCurrentCompensation`.
   What happens, and what data-model change fixes it for good?
5. Why is `Decimal + 2` a string in JS, but `Decimal - 2` a number? Where else in this repo could the same trap be waiting?
6. The Social Security rule is `WAGE_BASE_CAP` with YTD from `loadYtd`. Give two ways today's YTD can be wrong: one about *which* runs count, one about *time*.
7. Two managers click "Approve" on the same leave request at the same moment. Walk through `decideLeaveRequest` line by line: what ends up in
   `usedDays`? Fix it without a distributed lock.
8. The README promises a domain-event outbox. Read `domain-events-worker.cjs`: list three ways an event can be lost or processed twice,
   and what "done" would require.
9. `resolveOrganizationId` protects the primary record. Show one request that still leaks another tenant's data, and the helper
   you'd add so the whole class goes away.
10. You're given one week and no tests. In what order would you fix the payroll 500s, the missing payroll state guards, float tax math and
    the calculate-transaction timeout? What would you do *before* any of them?
