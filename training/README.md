# Velocity Grid: training pack (B07, DRILL tier)

Velocity Grid is an AI-generated Employer-of-Record SaaS (Next.js 16 in plain JS, Prisma/Postgres) with **no tests**. This pack treats it as a
**legacy rescue**: pin current behaviour with characterization tests, review it blind, then work two incidents that plain JS and missing tests let ship.

**Spoilers:** `fable/` and `docs/` are an earlier finished review (since extended; see the last section of `_answers/review.md`). Don't read them until you've finished `review/EXERCISE.md`; that includes `docs/file-explanations/`, whose per-file notes name most of the defects. `_answers/` is sealed.

## Suggested order (≈ 9-10 h)
| # | What | File | Time |
|---|---|---|---|
| 1 | Blind review (60 min), then compare | `review/EXERCISE.md` → `review/COMPARE.md` | 1.5 h |
| 2 | Legacy rescue: characterization suite for calculate → approve → process on real Postgres | `review/CHARACTERIZATION_PAYROLL.md` + `harness/` | 3 h |
| 3 | INC-001: completed payroll run, no payslips | `incidents/001-completed-run-no-payslips.md` + branch | 1.5 h |
| 4 | INC-002: pending leave days jump (3 + 2 = 32) | `incidents/002-leave-pending-days-jump.md` + branch | 1 h |
| 5 | Interview: 10 questions + 4 stories | `interview/TECHNICAL_QUESTIONS.md`, `interview/PROJECT_STORIES.md` | 1.5 h |

Do step 2 before step 3: your own suite should catch INC-001. That's the proof it has teeth.

## Incident branches (based on baseline `99bb8b2`)
- `training/incidents/001-completed-run-no-payslips`
- `training/incidents/002-leave-pending-days-jump`

Check each one out in a worktree (`git worktree add ../vg-inc-001 training/incidents/001-completed-run-no-payslips`), never on your main checkout.

**If the branches are missing.** In a fresh clone of `elirc/vg`, `origin` has only `main`, and the baseline `99bb8b2` is not in its history
(the pack was written against a local repository that was later re-imported). You can still do both incidents: each brief shows the
complete diff of the bad PR. Recreate it yourself:

```bash
git worktree add -b training/incidents/001-completed-run-no-payslips ../vg-inc-001 main
# apply the diff from incidents/001-completed-run-no-payslips.md to src/services/payroll.service.js by hand, then commit
```

The line numbers in the briefs and answers match `main` as it is in this clone.

## Layout
```
harness/     vitest + throwaway-Postgres harness (no package.json change), your test skeleton
review/      EXERCISE.md, COMPARE.md, CHARACTERIZATION_PAYROLL.md
incidents/   2 on-call briefs (symptoms only)
interview/   TECHNICAL_QUESTIONS.md (10), PROJECT_STORIES.md (4)
_answers/    review.md (23 findings), characterization/ (reference suite), incidents/, interview.md
```

## Central concepts (linked, not repeated)
The pages live outside this repository, in the author's `Desktop\opusorganize\apprenticeship\curriculum\` (the relative links in the briefs
only resolve on that machine). Without them, the topic names below are enough to search for:
- 04 characterization tests
- 05 verify before trust
- 03 concurrency races
- 01 transactional outbox
