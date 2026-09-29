# Legacy rescue, step 1: pin the payroll path before anyone touches it (≈3 h)

Concept: [curriculum 04, characterization tests](../../../../../opusorganize/apprenticeship/curriculum/04-characterization-tests.md).

**Ticket (from your lead).**
> We're about to fix several payroll bugs (the 500s, state guards, float money). `payroll.service.js` has zero tests, and every fix so far
> has broken something else. Before *any* fix PR, give me a test suite that pins what calculate → approve → process does **today**,
> bugs included, running against a real Postgres. No changes to `src/` and no new dependencies in `package.json`.

**Harness (already built):** `training/harness/`. Read its `README.md`: throwaway Postgres in Docker, vitest run through `npx`,
`truncateAll()`, `actingUser()`, and `useTempCwd()` (so payslip PDFs don't land in the repo). Your file is
`training/harness/payroll.characterization.test.mjs`, which already contains the `it.todo` skeleton.

## Explain before touching (write the answers at the top of your test file as a comment)
1. Which functions are the seams? What does each one read, write, and emit (audit, `DomainEvent`, `Notification`, PDF file)?
2. Design a fixture of **5-7 employees**, each there for a reason. At least one must exercise: a rounding edge, a missing compensation,
   a country-code mismatch, an excluded status, and a compensation dated in the future. Compute every expected amount **by hand** first
   (`TaxRule` rows are global, keyed by `countryCode`; see `computeTaxForRule`).
3. Which assertions would you *not* pin (timestamps, cuids), and how do you still make the test meaningful?
4. Which of today's behaviours do you expect to be bugs? You'll mark them `// BUG?` and still assert them.

## Definition of done
- Every `it.todo` replaced. Suite green twice in a row on a fresh database.
- Totals and per-item amounts asserted **exactly** (BigInt minor units), not `> 0`.
- At least 5 `// BUG?` pins, each with a one-line production story.
- Covers re-running calculate, approve from an illegal state, and processing twice.
- Proof it has teeth: check out incident branch `training/incidents/001-completed-run-no-payslips` in a worktree, run your suite
  there, and record which tests fail. If none fail, your suite is too weak.
- A 5-line note: which `BUG?` you'd fix first, and which test would flip when you do.

<details><summary>Hints</summary>

- `approvePayrollRun` returns the run row. The interesting state is in `PayrollItem`, so query it.
- Look at which client `calculatePayrollRun` uses for `loadCurrentCompensation` / `loadYtd`: `tx` or `db`? On a slow disk, what does that do to the 5 s transaction timeout?
- `JSON.stringify` on the returned run is a one-line test for a very visible bug.
- For the future-dated compensation, read `addCompensationRecord` in `employee.service.js`, not only the payroll reader.
</details>

Reference: `training/_answers/characterization/payroll.characterization.test.mjs` (open it only after your suite is green).
