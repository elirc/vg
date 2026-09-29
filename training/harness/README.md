# Characterization harness

A throwaway-Postgres test harness that exercises the real services (`src/services/*.service.js`) without adding anything to `package.json`.
Concept page: `Desktop\opusorganize\apprenticeship\curriculum\04-characterization-tests.md`.

## One-time setup (~10 min on this laptop)

```bash
npm ci                     # uses package-lock.json; also runs `prisma generate`
npx prisma generate        # run it again if tests say "@prisma/client did not initialize yet"
docker run -d --name vg-training-pg -e POSTGRES_PASSWORD=vgtrain -e POSTGRES_DB=vg_training -p 55437:5432 postgres:16-alpine
```

## Run

```bash
# Use 127.0.0.1, not localhost: on this machine localhost resolved to ::1 and Prisma got P1001.
export VG_TEST_DATABASE_URL="postgresql://postgres:vgtrain@127.0.0.1:55437/vg_training?schema=public"
npx -y vitest@3 run --config training/harness/vitest.config.mjs harness      # only your tests
```

- `global-setup.mjs` runs `prisma db push` against that URL. It refuses any database whose name lacks `test` or `training`.
- Tests import services with the `@/` alias exactly like the app does, and use `globals: true`. **Do not** `import "vitest"`.
- `helpers.mjs` gives you `truncateAll()`, `actingUser()`, `useTempCwd()` (payslip PDFs go to a temp dir, not the repo) and `plain()`.
- Clean up afterwards: `docker rm -f vg-training-pg`.

## Known environment traps (observed 2026-09-24)

- **Slow disk, so the default 5 s interactive-transaction timeout matters.** `calculatePayrollRun` does its compensation/YTD reads through `db` rather than `tx`,
  inside a `$transaction`. On a slow machine this ran past 5 s and failed with `Transaction not found`. That is a finding about the code, not
  harness noise. Write down what it tells you about running payroll for 500 employees.
- Prisma blocks `db push --force-reset` and `migrate reset` when it detects an AI agent. The harness therefore uses a plain `db push` plus `TRUNCATE`.
