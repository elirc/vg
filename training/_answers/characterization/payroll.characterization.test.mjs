// SEALED REFERENCE: characterization tests for calculate -> approve -> process
// (src/services/payroll.service.js). These tests pin what the code DOES today, bugs included.
// Lines marked `BUG?` are pinned on purpose: each one is a decision to make later, not a fix to slip in now.
//
// Run: see training/harness/README.md. Filter to just this file with:
//   npx -y vitest@3 run --config training/harness/vitest.config.mjs _answers
import fs from "node:fs";
import path from "node:path";
import { db, truncateAll, actingUser, useTempCwd } from "../../harness/helpers.mjs";
import {
  createPayrollRun,
  calculatePayrollRun,
  approvePayrollRun,
  processPayrollRun,
} from "@/services/payroll.service";

const JAN = {
  periodStart: "2026-01-01T00:00:00.000Z",
  periodEnd: "2026-01-31T00:00:00.000Z",
  payDate: "2026-01-31T00:00:00.000Z",
  currency: "USD",
};
const FEB = {
  periodStart: "2026-02-01T00:00:00.000Z",
  periodEnd: "2026-02-28T00:00:00.000Z",
  payDate: "2026-02-28T00:00:00.000Z",
  currency: "USD",
};

let cwd;
let f; // fixture handles

async function seedFixture() {
  const org = await db.organization.create({
    data: {
      name: "Char Co",
      legalName: "Char Co Inc.",
      headquartersCountry: "US",
      billingEmail: "billing@char.test",
      status: "ACTIVE",
    },
  });
  const role = await db.role.create({ data: { organizationId: org.id, name: "CLIENT_ADMIN", type: "CLIENT_ADMIN" } });
  const adminRow = await db.user.create({
    data: { organizationId: org.id, email: "admin@char.test", firstName: "Ada", lastName: "Admin" },
  });
  await db.userRole.create({ data: { userId: adminRow.id, roleId: role.id, organizationId: org.id } });
  const workerUser = await db.user.create({
    data: { organizationId: org.id, email: "e1@char.test", firstName: "Eve", lastName: "One" },
  });

  const emp = (data) =>
    db.employee.create({
      data: {
        organizationId: org.id,
        personalEmail: `${data.firstName.toLowerCase()}@char.test`,
        jobTitle: "Engineer",
        startDate: new Date("2025-06-01T00:00:00Z"),
        lastName: "Test",
        employmentCountry: "US",
        status: "ACTIVE",
        ...data,
      },
    });
  const comp = (employeeId, amountMinor, effectiveDate = "2025-06-01T00:00:00Z") =>
    db.compensation.create({
      data: { employeeId, amountMinor: BigInt(amountMinor), currency: "USD", payFrequency: "MONTHLY", effectiveDate: new Date(effectiveDate) },
    });

  const e1 = await emp({ firstName: "E1", userId: workerUser.id }); // plain case, has a login -> gets payslip notification
  await comp(e1.id, 500000); // $5,000.00
  const e2 = await emp({ firstName: "E2", status: "ONBOARDING" }); // float-rounding case
  await comp(e2.id, 104750); // $1,047.50
  const e3 = await emp({ firstName: "E3" }); // no compensation at all
  const e4 = await emp({ firstName: "E4", employmentCountry: "us" }); // lowercase country
  await comp(e4.id, 400000);
  const e5 = await emp({ firstName: "E5", status: "TERMINATED" }); // excluded by status filter
  await comp(e5.id, 999900);
  const e6 = await emp({ firstName: "E6" }); // only a FUTURE-dated compensation (a raise entered early)
  await comp(e6.id, 700000, "2026-03-01T00:00:00Z");

  // TaxRule has no organizationId: rules are global, keyed by countryCode.
  await db.taxRule.createMany({
    data: [
      { countryCode: "US", taxType: "INCOME", paidBy: "EMPLOYEE", calculationType: "FLAT_RATE", brackets: [{ rate: 0.2 }], effectiveDate: new Date("2024-01-01") },
      { countryCode: "US", taxType: "SOCIAL_SECURITY", paidBy: "BOTH", calculationType: "WAGE_BASE_CAP", brackets: [{ rate: 0.062 }], wageBaseCapMinor: BigInt(16860000), effectiveDate: new Date("2024-01-01") },
      {
        countryCode: "US", taxType: "LOCAL", paidBy: "EMPLOYEE", calculationType: "PROGRESSIVE_BRACKET",
        brackets: [{ min: 0, max: 1000, rate: 0.01 }, { min: 1000, max: null, rate: 0.02 }],
        effectiveDate: new Date("2024-01-01"),
      },
    ],
  });

  const admin = actingUser({ id: adminRow.id, organizationId: org.id });
  return { org, admin, adminRow, workerUser, e1, e2, e3, e4, e5, e6 };
}

async function itemsByName(runId) {
  const items = await db.payrollItem.findMany({ where: { payrollRunId: runId }, include: { employee: true } });
  return Object.fromEntries(items.map((i) => [i.employee.firstName, i]));
}

beforeEach(async () => {
  await truncateAll();
  cwd = useTempCwd();
  f = await seedFixture();
});

afterEach(() => cwd.restore());
afterAll(() => db.$disconnect());

describe("calculatePayrollRun (today's behavior)", () => {
  it("moves the run to PENDING_APPROVAL with these exact totals", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    const result = await calculatePayrollRun(f.admin, run.id);

    expect(result.status).toBe("PENDING_APPROVAL");
    expect(result.totalGrossMinor).toBe(1004750n); // E1 + E2 + E4 only
    expect(result.totalNetMinor).toBe(836211n);
    expect(result.totalEmployerCostMinor).toBe(1042244n); // gross + employer SS of E1 and E2
  });

  it("pins every item, including the suspicious ones", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    await calculatePayrollRun(f.admin, run.id);
    const items = await itemsByName(run.id);

    expect(Object.keys(items).sort()).toEqual(["E1", "E2", "E3", "E4", "E6"]); // E5 TERMINATED: no item

    expect(items.E1).toMatchObject({
      status: "CALCULATED", grossPayMinor: 500000n, totalEmployeeTaxMinor: 140000n,
      totalEmployerTaxMinor: 31000n, netPayMinor: 360000n, ytdGrossMinor: 500000n, ytdTaxMinor: 140000n,
    });
    expect(items.E1.taxes).toEqual([
      { taxType: "INCOME", employeeAmountMinor: "100000", employerAmountMinor: "0" },
      { taxType: "SOCIAL_SECURITY", employeeAmountMinor: "31000", employerAmountMinor: "31000" },
      { taxType: "LOCAL", employeeAmountMinor: "9000", employerAmountMinor: "0" },
    ]);

    // BUG? (fable B1) 104750 * 6.2% = 6494.5 cents exactly; half-up gives 6495. The float path gives 6494.
    expect(items.E2.taxes.find((t) => t.taxType === "SOCIAL_SECURITY").employeeAmountMinor).toBe("6494");
    expect(items.E2).toMatchObject({ status: "CALCULATED", totalEmployeeTaxMinor: 28539n, netPayMinor: 76211n });

    // BUG? no compensation -> FAILED with zeros, yet the run still says PENDING_APPROVAL (fable B5).
    expect(items.E3).toMatchObject({ status: "FAILED", errorReason: "Missing current compensation", grossPayMinor: 0n });

    // BUG? "us" != "US": no rule matches, so tax is silently zero (fable B4).
    expect(items.E4).toMatchObject({ status: "CALCULATED", grossPayMinor: 400000n, totalEmployeeTaxMinor: 0n, netPayMinor: 400000n });
    expect(items.E4.taxes).toEqual([]);

    // BUG? (new) addCompensationRecord flips the old row to isCurrent=false the moment a future-dated raise is entered,
    // leaving only the future row "current". loadCurrentCompensation requires effectiveDate <= periodEnd, so the
    // employee is not paid at all until the raise takes effect. (Fixture reproduces that end state directly.)
    expect(items.E6).toMatchObject({ status: "FAILED", errorReason: "Missing current compensation" });
  });

  it("writes one audit row, one domain event and one notification per CLIENT_ADMIN", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    await calculatePayrollRun(f.admin, run.id);

    const audits = await db.auditLog.findMany({ where: { resourceId: run.id }, orderBy: { createdAt: "asc" } });
    expect(audits.map((a) => a.action)).toEqual(["payroll.run.created", "payroll.run.calculated"]);
    expect(audits[1].changes).toEqual({ totalGrossMinor: "1004750", totalNetMinor: "836211", totalEmployerCostMinor: "1042244" });

    const events = await db.domainEvent.findMany({ where: { aggregateId: run.id } });
    expect(events.map((e) => e.eventType)).toEqual(["payroll.calculated"]);

    const notes = await db.notification.findMany({ where: { userId: f.adminRow.id } });
    expect(notes.map((n) => n.title)).toEqual(["Payroll pending approval"]);
  });

  it("returns a row that JSON.stringify cannot serialize (this is why the API answers 500: fable A1)", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    const result = await calculatePayrollRun(f.admin, run.id);
    expect(() => JSON.stringify(result)).toThrow(TypeError);
  });

  it("is re-runnable: same numbers, but notifications and events are duplicated", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    await calculatePayrollRun(f.admin, run.id);
    const again = await calculatePayrollRun(f.admin, run.id);

    expect(again.totalNetMinor).toBe(836211n);
    expect(await db.payrollItem.count({ where: { payrollRunId: run.id } })).toBe(5); // upsert, no duplicates
    expect(await db.notification.count({ where: { userId: f.adminRow.id } })).toBe(2); // BUG? duplicate
    expect(await db.domainEvent.count({ where: { aggregateId: run.id, eventType: "payroll.calculated" } })).toBe(2);
  });
});

describe("approvePayrollRun (today's behavior)", () => {
  it("approves the run and flips CALCULATED items only", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    await calculatePayrollRun(f.admin, run.id);
    const approved = await approvePayrollRun(f.admin, run.id);

    expect(approved).toMatchObject({ status: "APPROVED", approvedById: f.adminRow.id });
    const items = await itemsByName(run.id);
    expect(items.E1).toMatchObject({ status: "APPROVED", approvedById: f.adminRow.id });
    expect(items.E3.status).toBe("FAILED");
    expect(items.E6.status).toBe("FAILED");
    const audit = await db.auditLog.findFirst({ where: { resourceId: run.id, action: "payroll.run.approved" } });
    expect(audit).not.toBeNull();
  });

  it("BUG? approves a DRAFT run that was never calculated (fable A5)", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    const approved = await approvePayrollRun(f.admin, run.id);
    expect(approved.status).toBe("APPROVED");
    expect(approved.totalGrossMinor).toBeNull();
  });
});

describe("processPayrollRun (today's behavior)", () => {
  it("pays APPROVED items, writes a PDF per item, notifies only employees with a login", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    await calculatePayrollRun(f.admin, run.id);
    await approvePayrollRun(f.admin, run.id);
    const done = await processPayrollRun(f.admin, run.id);

    expect(done.status).toBe("COMPLETED");
    expect(done.processedAt).toBeInstanceOf(Date);

    const items = await itemsByName(run.id);
    for (const name of ["E1", "E2", "E4"]) {
      expect(items[name].status).toBe("PAID");
      expect(items[name].payslipUrl).toBe(`/api/documents/payslips/${items[name].id}`);
      expect(fs.existsSync(path.join(cwd.dir, "storage", "payslips", `${items[name].id}.pdf`))).toBe(true);
    }
    expect(items.E3.status).toBe("FAILED");

    const payslipNotes = await db.notification.findMany({ where: { title: "Payslip available" } });
    expect(payslipNotes.map((n) => n.userId)).toEqual([f.workerUser.id]);

    const events = await db.domainEvent.findMany({ where: { aggregateId: run.id }, orderBy: { createdAt: "asc" } });
    expect(events.map((e) => e.eventType)).toEqual(["payroll.calculated", "payroll.processed"]);
  });

  it("BUG? processes a run that was never approved: COMPLETED with nobody paid (fable A5)", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    await calculatePayrollRun(f.admin, run.id);
    const done = await processPayrollRun(f.admin, run.id);

    expect(done.status).toBe("COMPLETED");
    expect(await db.payrollItem.count({ where: { payrollRunId: run.id, status: "PAID" } })).toBe(0);
  });

  it("BUG? processing twice re-completes the run and emits a second payroll.processed event", async () => {
    const run = await createPayrollRun(f.admin, JAN);
    await calculatePayrollRun(f.admin, run.id);
    await approvePayrollRun(f.admin, run.id);
    await processPayrollRun(f.admin, run.id);
    await processPayrollRun(f.admin, run.id);

    expect(await db.domainEvent.count({ where: { aggregateId: run.id, eventType: "payroll.processed" } })).toBe(2);
    expect(await db.notification.count({ where: { title: "Payslip available" } })).toBe(1); // items already PAID
  });
});

describe("year-to-date (today's behavior)", () => {
  it("counts earlier runs in the same year, including runs that were only CALCULATED", async () => {
    const jan = await createPayrollRun(f.admin, JAN);
    await calculatePayrollRun(f.admin, jan.id); // never approved, never paid
    const feb = await createPayrollRun(f.admin, FEB);
    await calculatePayrollRun(f.admin, feb.id);

    const items = await itemsByName(feb.id);
    // BUG? an unapproved January run inflates February's YTD (and therefore the wage-base cap).
    expect(items.E1.ytdGrossMinor).toBe(1000000n);
  });
});
