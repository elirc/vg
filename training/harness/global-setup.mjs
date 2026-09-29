import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export default function setup() {
  const url = process.env.VG_TEST_DATABASE_URL;
  if (!url) {
    throw new Error("Set VG_TEST_DATABASE_URL to a THROWAWAY Postgres database (see training/harness/README.md).");
  }

  const dbName = new URL(url).pathname.replace(/^\//, "");
  if (!/test|training/i.test(dbName)) {
    throw new Error(`Refusing to wipe database "${dbName}": its name must contain "test" or "training".`);
  }

  // The repo has no migrations (only `db push`), so the harness does the same. It is additive on a fresh
  // database; tests reset data themselves with truncateAll(). If the schema drifted, drop the database by hand.
  execSync("npx prisma db push --skip-generate", {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
