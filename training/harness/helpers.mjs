// Small, boring helpers for characterization tests. No assertions live here.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { db } from "@/lib/db";

/** Empty every table in the public schema (fast reset between tests). */
export async function truncateAll() {
  const rows = await db.$queryRawUnsafe(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
  );
  const tables = rows.map((r) => `"public"."${r.tablename}"`).join(", ");
  if (tables) {
    await db.$executeRawUnsafe(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
  }
}

/**
 * The services only read user.id, user.organizationId and user.roles (via resolveOrganizationId).
 * This mirrors the shape normalizeUserContext() in src/lib/auth.js produces.
 */
export function actingUser({ id, organizationId, roles = ["CLIENT_ADMIN"], permissions = [] }) {
  return { id, organizationId, roles, permissions, email: `${id}@example.test`, status: "ACTIVE" };
}

/**
 * payroll.service.js writes PDFs to path.join(process.cwd(), "storage", "payslips").
 * Point cwd at a temp dir so tests never write into the repo. Returns { dir, restore }.
 */
export function useTempCwd() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vg-char-"));
  const original = process.cwd;
  process.cwd = () => dir;
  return {
    dir,
    restore() {
      process.cwd = original;
    },
  };
}

/** BigInt-safe deep copy, handy for toMatchInlineSnapshot / toEqual on Prisma rows. */
export function plain(value) {
  return JSON.parse(
    JSON.stringify(value, (_key, v) => (typeof v === "bigint" ? `${v}n` : v)),
  );
}

export { db };
