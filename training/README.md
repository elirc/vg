# Velocity Grid: training pack (B07, DRILL tier)

Velocity Grid is an AI-generated Employer-of-Record SaaS (Next.js 16 in plain JS, Prisma/Postgres) with **no tests**. This pack treats it as a
**legacy rescue**: pin current behaviour with characterization tests, review it blind, then work two incidents that plain JS and missing tests let ship.

**Spoilers:** `fable/` and `docs/` are an earlier finished review. Don't read them until you've finished `review/EXERCISE.md`. `_answers/` is sealed.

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

## Layout
```
harness/     vitest + throwaway-Postgres harness (no package.json change), your test skeleton
review/      EXERCISE.md, COMPARE.md, CHARACTERIZATION_PAYROLL.md
incidents/   2 on-call briefs (symptoms only)
interview/   TECHNICAL_QUESTIONS.md (10), PROJECT_STORIES.md (4)
_answers/    review.md (23 findings), characterization/ (reference suite), incidents/, interview.md
```

## Central concepts (linked, not repeated)
The pages live in `Desktop\opusorganize\apprenticeship\curriculum\`:
- 04 characterization tests
- 05 verify before trust
- 03 concurrency races
- 01 transactional outbox
