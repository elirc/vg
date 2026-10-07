# INC-002: "My pending leave says 32 days and I only asked for 2"

**Branch:** `training/incidents/002-leave-pending-days-jump` (check it out in a worktree; don't switch main)
(If the branch is not in your clone, create it from `main` and apply the diff shown under "Changes deployed" / "Deployed" below; see `training/README.md`.)
**Severity:** SEV-2. **Reported:** Tue 2026-03-10, 4 tickets in 2 hours from 2 orgs.

## Symptom (tickets, paraphrased)
- "I asked for 3 days last week (still pending) and 2 days today. My balance now shows **32 pending days**."
- "I have 20 days of vacation and only one 5-day request, but every new request fails with **Insufficient leave balance**."
- "My first-ever request looks fine. It's the second one that breaks."

## What on-call sees
Context: accrual isn't built yet, so support loads `balanceDays` for each employee with SQL at the start of the year.

```
SELECT e."firstName", b."balanceDays", b."pendingDays", b."usedDays", b."updatedAt"
FROM "LeaveBalance" b JOIN "Employee" e ON e.id = b."employeeId" WHERE b."updatedAt" > now() - interval '1 day';
 Maya  | 20.00 | 32.00 | 0.00 | 2026-03-10 09:14
 Omar  | 15.00 | 51.00 | 2.00 | 2026-03-10 10:02
 Lina  | 25.00 |  4.00 | 0.00 | 2026-03-10 10:40   <- first request ever, looks right
```
```
SELECT "totalDays", status, "createdAt" FROM "LeaveRequest" WHERE "employeeId" = '<Maya>' ORDER BY "createdAt";
 3.00 | PENDING | 2026-03-03
 2.00 | PENDING | 2026-03-10
```
App log: no errors except `AppError 400 Insufficient leave balance` on `POST /api/leave/requests`, which went from about 1/day to 60/day since Monday.

## Deployed Monday
PR #517 `refactor(leave): drop redundant toDecimal parsing in createLeaveRequest`. The author wrote: "Prisma already gives us numbers, this was dead weight."
```diff
-    const available = toDecimal(balance.balanceDays) - toDecimal(balance.pendingDays) - toDecimal(balance.usedDays);
+    // Prisma already returns numeric values for Decimal columns; no need to re-parse them.
+    const available = balance.balanceDays - balance.pendingDays - balance.usedDays;
@@
-        pendingDays: toDecimal(balance.pendingDays) + requestedDays,
+        pendingDays: balance.pendingDays + requestedDays,
```

## Your job (write it down before you open the answer)
1. Predict Maya's `pendingDays` after each of her two requests, and show the arithmetic the runtime *actually* performs. Then check it
   in a Node REPL against this repo's `@prisma/client` (`Prisma.Decimal`).
2. Why is the `available < requestedDays` check on the line above apparently still correct, while the update line is wrong?
3. Why did Lina's first request come out right? Explain Omar's 51.
4. The fix. Is reverting enough, or should the update become something else? (Look at what else is wrong with this read-modify-write; see
   [curriculum 03](../../../../../opusorganize/apprenticeship/curriculum/03-concurrency-races.md).)
5. A data-repair query for the affected balances. What is the source of truth for `pendingDays`?
6. A regression test that fails on this branch and passes on main.

Sealed answer: `training/_answers/incidents/002-leave-pending-days-jump.md`
