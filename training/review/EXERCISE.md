# Blind review: Velocity Grid (60 minutes)

**Setup.** Velocity Grid is an Employer-of-Record SaaS: Next.js 16 App Router in plain JavaScript, Prisma + Postgres, and a BullMQ/outbox layer.
About 4,000 lines in `src/services` + `src/lib`, a 1,100-line `prisma/schema.prisma`, and **zero tests**. Pretend it's a PR titled
"MVP: payroll, leave, contracts, billing", and you're the last reviewer before a real customer runs January payroll on it.

**Do not open `fable/`, `docs/` or `training/_answers/` until you're done.** `fable/` is someone else's finished review, so opening it spoils the exercise.

## Scope and route (suggested)
1. 10 min: `README.md`, `prisma/schema.prisma` (skim the models and enums), `src/lib/api.js`, `src/lib/auth.js`, `src/services/context.js`.
2. 25 min, money and time: `src/services/payroll.service.js` (the whole file), `src/lib/money.js`, `src/services/leave.service.js`,
   `src/services/employee.service.js` (`addCompensationRecord`).
3. 15 min, tenancy and edges: `src/app/api/documents/payslips/[id]/route.js`, `src/services/contract.service.js`, `src/workers/domain-events-worker.cjs`,
   `src/lib/queue.js`.
4. 10 min: write up.

## Output (in `training/review/MY_REVIEW.md`)
List findings by severity (**S1** data loss, money or security · **S2** wrong behaviour users will hit · **S3** operability or maintainability).
Each finding needs:
- `file:line` evidence
- the failure *as a production story* ("employee X is paid $0 in March because …")
- a one-line fix direction

Aim for 12+. At least 3 must be about **money or dates in payroll**, and at least 2 about **what happens when a step runs twice or partly fails**.

Also tag each finding that looks like a typical **old-AI-generated smell**: a docs claim the code doesn't back, a fake integration, a silent
fallback, a schema bigger than the code, a missing transaction boundary.

Questions to force depth (answer them in the review):
- Walk one employee through calculate → approve → process. Which reads happen *outside* the transaction that the writes are in?
- What does the outbox worker do with an event whose first attempt failed?
- The implementation plan (`docs/improved-implementation-plan.md`) lists field encryption as a safeguard, and `employee.service.js` decrypts a bank-account field. Is anything actually encrypted? Where would you check?

Then fill in `COMPARE.md` against `training/_answers/review.md`.
