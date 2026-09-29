# Project stories: Velocity Grid (complete them *after* doing the work)

Use STAR, and keep each one under 2 minutes spoken. Fill the brackets with what *you* did and measured. Don't claim what you didn't do.

## 1. Legacy rescue: "pin it before you fix it"
- **S:** An AI-generated EOR payroll service (`payroll.service.js`, 650 lines) with zero tests, several known bugs, and a lead asking for fixes.
- **T:** Make the fixes safe.
- **A:** I built a throwaway-Postgres harness without touching `package.json`. I wrote [N] characterization tests with a hand-computed
  fixture and pinned [N] suspicious behaviours as `BUG?` instead of fixing them. Then I proved the suite had teeth by running it against a seeded bug branch: [which tests failed].
- **R:** [what the suite found that nobody knew: e.g. the future-dated raise that zeroes pay]. Follow-up question to expect: "Why not just write correct tests?"

## 2. Debugging: the payroll that completed but paid nobody (INC-001)
- **S/T:** A run showed COMPLETED, 0 payslips, and every payroll call had returned 500 for months.
- **A:** I ruled out the noisy 500s, followed the item state instead of the logs, and found a dropped `await` on a lazy Prisma query.
- **R:** [fix + regression test + the "completed with 0 paid" guard]. Lesson: [alert fatigue / silent success on empty sets].

## 3. Trade-off: fixing leave balances (INC-002)
- **S/T:** A "cleanup" refactor turned `Decimal + number` into string concatenation (pending 3 + 2 = 32).
- **A:** I chose an atomic `increment` over reverting to `parseFloat` because [lost-update race, float money]. I repaired the data from the source of truth (sum of PENDING requests).
- **R:** [numbers repaired, test added]. Trade-off to discuss: DB-side arithmetic vs app-side Decimal math.

## 4. Agent-caught / review-caught bug
- **S:** A review of an AI-generated codebase that already had a written review (`fable/`).
- **A:** I found [R5 future-dated raise / R7 time-zone YTD]. The earlier review missed it because [it needed two files, or a non-UTC host].
- **R:** [how you verified it: a harness test]. Point to make: reviews that read files one at a time miss cross-file invariants.
