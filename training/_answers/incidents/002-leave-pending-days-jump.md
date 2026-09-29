# SEALED: INC-002 pending leave days jump

## Root cause
Prisma returns `Decimal` columns (`LeaveBalance.pendingDays @db.Decimal(10,2)`, `prisma/schema.prisma:772`) as **`Prisma.Decimal`
objects** (decimal.js), not JS numbers. The comment in PR #517 is false.

The JS `+` operator on an object calls `valueOf()`, and `Decimal.prototype.valueOf()` returns a **string**. So:
```
balance.pendingDays + requestedDays   // Decimal("3") + 2  ->  "3" + 2  ->  "32"
```
Prisma accepts the string `"32"` for a Decimal column and stores `32.00`. Verified with this repo's `@prisma/client`:
`new Decimal(0) + 3 === "03"`, `new Decimal(3) + 2 === "32"`, `new Decimal("1.5") + 1 === "1.51"`.

- **Maya:** 0 → `"03"` = 3 (looks right) → `"3" + 2` = `"32"` → 32.
- **Lina:** first request, `"0" + 4` = `"04"` = 4. Right by accident. That's why "the first request works".
- **Omar:** pending 5 plus a 1-day request gives `"51"`.

## Why the `available` line still "works"
`-` has no string meaning, so `Decimal - Decimal` coerces both sides to numbers: `20 - 3 - 0 = 17`. The check stays numerically correct.
It now compares against the corrupted `pendingDays`, though: Maya has `20 - 32 = -12`, so every new request gets 400. Same refactor,
same kind of expression, two different operators, two different behaviours. That asymmetry is why review missed it.

## Diagnostic path
1. The data shows digit concatenation (3 then 2 → 32; 5 then 1 → 51). Recognise the pattern: **string concatenation, not arithmetic**.
2. Grep the deploy for `+` on DB values → PR #517, update line.
3. Confirm in a REPL with `Prisma.Decimal`, then reproduce with a harness test.

## Fix
Don't just revert: the original `toDecimal` (`parseFloat`) turns money-like decimals into floats, and the read-modify-write is the
lost-update race from fable B2 / [curriculum 03](../../../../../../opusorganize/apprenticeship/curriculum/03-concurrency-races.md).
Let the database do the arithmetic, atomically:
```js
await tx.leaveBalance.update({
  where: { id: balance.id },
  data: { pendingDays: { increment: requestedDays } },
});
```
For the availability check, use Decimal math (`balance.balanceDays.minus(balance.pendingDays).minus(balance.usedDays).lessThan(requestedDays)`)
or a conditional update. Apply the same change in `decideLeaveRequest` (`leave.service.js:255-283`).

## Data repair
`pendingDays` is derived data. The source of truth is the sum of `PENDING` requests:
```sql
UPDATE "LeaveBalance" b SET "pendingDays" = COALESCE((
  SELECT SUM(r."totalDays") FROM "LeaveRequest" r
  WHERE r."employeeId" = b."employeeId" AND r."policyId" = b."policyId" AND r.status = 'PENDING'), 0)
WHERE b."updatedAt" >= '2026-03-09';   -- deploy time; run inside a transaction, SELECT the diff first
```
Also tell the employees whose requests got a false 400 that they can retry. Those rejections created no rows, so nothing else to repair.

## Regression test (fails on the branch, passes on main)
```js
it("two requests add up to 5 pending days", async () => {
  // seed org, employee, policy, and a LeaveBalance with balanceDays 20 (no accrual exists)
  await createLeaveRequest(admin, { employeeId, policyId, startDate: d("2026-03-03"), endDate: d("2026-03-05") });
  await createLeaveRequest(admin, { employeeId, policyId, startDate: d("2026-03-10"), endDate: d("2026-03-11") });
  const b = await db.leaveBalance.findFirst({ where: { employeeId } });
  expect(b.pendingDays.toString()).toBe("5");   // branch: "32"
});
```

## Model postmortem (short)
- **Trigger:** a "remove redundant parsing" refactor based on a false belief about the ORM's types, plus JS `+` overloading.
- **Why not caught:** no tests on leave; plain JS (TypeScript types `pendingDays` as `Prisma.Decimal`, and `Decimal + number` is a compile error).
- **Actions:** atomic increment; Decimal-aware check; recompute balances; a characterization test for create/decide; `// @ts-check` on services.
- **Lesson:** "the ORM returns numbers" is a claim to verify in a REPL in 30 seconds, not in production.
