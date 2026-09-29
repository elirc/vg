// YOUR characterization tests for calculate -> approve -> process. See training/review/CHARACTERIZATION_PAYROLL.md.
// Replace each it.todo with a real test. Assert what the code does TODAY; mark suspicious pins with `// BUG?`.
import { db, truncateAll, actingUser, useTempCwd } from "./helpers.mjs";
// import { createPayrollRun, calculatePayrollRun, approvePayrollRun, processPayrollRun } from "@/services/payroll.service";

afterAll(() => db.$disconnect());

describe("calculatePayrollRun", () => {
  it.todo("run status + the three totals for a fixture you can compute by hand");
  it.todo("one item per eligible employee, with exact minor-unit amounts and the taxes JSON");
  it.todo("the edge employees you chose (write down why each one is in the fixture)");
  it.todo("side effects: audit rows, domain events, notifications");
  it.todo("what happens when you calculate the same run twice");
});

describe("approvePayrollRun", () => {
  it.todo("happy path: run + item statuses");
  it.todo("an approval from a state that should be illegal");
});

describe("processPayrollRun", () => {
  it.todo("items paid, payslip files written, who gets notified");
  it.todo("processing twice / processing an unapproved run");
});

// Keep these imports "used" until you write real tests:
void truncateAll; void actingUser; void useTempCwd;
