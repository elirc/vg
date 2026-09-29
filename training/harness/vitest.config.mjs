// Characterization-test harness for Velocity Grid.
// It lives under training/ so that main's package.json stays untouched (no vitest dependency is added).
//
// Run it (from the repo root):
//   VG_TEST_DATABASE_URL="postgresql://postgres:<pw>@localhost:55437/vg_training?schema=public" \
//     npx -y vitest@3 run --config training/harness/vitest.config.mjs [path-filter]
//
// The database named in VG_TEST_DATABASE_URL is TRUNCATED by the tests (helpers.truncateAll).
// global-setup.mjs refuses to run unless the database name contains "test" or "training".
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export default {
  root,
  resolve: {
    alias: { "@": path.join(root, "src") },
  },
  test: {
    globals: true, // test files must not `import "vitest"`: vitest is not in this repo's node_modules
    environment: "node",
    include: ["training/**/*.test.mjs"],
    globalSetup: [path.join(root, "training", "harness", "global-setup.mjs")],
    fileParallelism: false, // one shared database
    testTimeout: 30_000,
    hookTimeout: 180_000,
    env: {
      DATABASE_URL: process.env.VG_TEST_DATABASE_URL ?? "",
      NODE_ENV: "test",
      REDIS_URL: "", // forces lib/queue.js into its "inline" (no-op) mode
    },
  },
};
