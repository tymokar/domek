import {
  ConflictError,
  type CreateExpenseRequest,
  type ExpenseDetails,
  type ExpenseShareAmount,
  type RecurringExpense,
  ValidationError,
} from "../../shared/types";
import { db } from "../db";
import {
  insertExpenseRow,
  parseExpenseDate,
  parseExpenseDetails,
  parseExpenseObject,
  parseExpenseVersion,
  validateExpenseUsers,
  validateExpenseCategory,
} from "../expense-write";
import { broadcastDataChanged } from "../events";
import { checkPendingSettlement } from "../settlement-lock";

const MAX_OCCURRENCES_PER_BATCH = 120;

let cachedNextSyncDate: string | null | undefined;
let cachedHasPendingOccurrences: boolean | undefined;

export function invalidateRecurringScheduleCache(): void {
  cachedNextSyncDate = undefined;
  cachedHasPendingOccurrences = undefined;
}

function refreshRecurringScheduleCache(): void {
  const next = db.query<{ next_date: string }, []>(
    "SELECT next_date FROM recurring_expenses WHERE active = 1 AND next_date IS NOT NULL ORDER BY next_date ASC LIMIT 1",
  ).get();
  cachedNextSyncDate = next?.next_date ?? null;
  cachedHasPendingOccurrences = db.query(
    "SELECT 1 FROM recurring_occurrences WHERE generated = 0 LIMIT 1",
  ).get() !== null;
}

type RecurringRow = {
  category_id: number | null;
  id: number;
  version: number;
  paid_by: number;
  amount_cents: number;
  title: string;
  first_date: string;
  next_date: string | null;
  active: number;
};

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function recurringToday(): string {
  const parts = dateFormatter.formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)!.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function nextMonthlyDate(firstDate: string, after: string, advance = true): string | null {
  const day = Number(firstDate.slice(8, 10));
  let year = Number(after.slice(0, 4));
  let month = Number(after.slice(5, 7)) + Number(advance);
  if (month === 13) {
    month = 1;
    year++;
  }
  if (year > 9999) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(Math.min(day, days)).padStart(2, "0")}`;
}

function getShares(id: number): ExpenseDetails["shares"] {
  const shares = db.query<ExpenseShareAmount, [number]>(
    "SELECT user_id, amount_cents FROM recurring_expense_shares WHERE recurring_expense_id = ? ORDER BY user_id",
  ).all(id);
  if (shares.length !== 2) throw new Error("Niepoprawny podział wydatku cyklicznego.");
  return [shares[0]!, shares[1]!];
}

function collectDue(cycle: RecurringRow, today: string, limit = MAX_OCCURRENCES_PER_BATCH): number {
  let date = cycle.next_date;
  let collected = 0;
  while (date !== null && date <= today && collected < limit) {
    db.query("INSERT INTO recurring_occurrences (recurring_expense_id, date) VALUES (?, ?) ON CONFLICT DO NOTHING").run(cycle.id, date);
    date = nextMonthlyDate(cycle.first_date, date);
    collected++;
  }
  if (collected > 0) db.query("UPDATE recurring_expenses SET next_date = ? WHERE id = ?").run(date, cycle.id);
  return collected;
}

function generatePending(): boolean {
  if (db.query("SELECT id FROM settlements WHERE confirmed_at IS NULL").get()) return false;
  const pending = db.query<RecurringRow & { occurrence_date: string }, []>(`
    SELECT r.*, o.date AS occurrence_date FROM recurring_occurrences o
    JOIN recurring_expenses r ON r.id = o.recurring_expense_id
    WHERE o.generated = 0 ORDER BY o.date, r.id LIMIT ${MAX_OCCURRENCES_PER_BATCH}
  `).all();
  const sharesByCycle = new Map<number, ExpenseDetails["shares"]>();
  for (const cycle of pending) {
    let shares = sharesByCycle.get(cycle.id);
    if (!shares) {
      shares = getShares(cycle.id);
      sharesByCycle.set(cycle.id, shares);
    }
    const expenseId = insertExpenseRow({
      category_id: cycle.category_id,
      paid_by: cycle.paid_by,
      amount_cents: cycle.amount_cents,
      title: cycle.title,
      date: cycle.occurrence_date,
      shares,
    });
    db.query("UPDATE recurring_occurrences SET generated = 1, expense_id = ? WHERE recurring_expense_id = ? AND date = ?").run(expenseId, cycle.id, cycle.occurrence_date);
  }
  return pending.length > 0;
}

export function synchronizeRecurringExpenses(): void {
  const today = recurringToday();
  if (
    cachedNextSyncDate !== undefined &&
    cachedHasPendingOccurrences === false &&
    (cachedNextSyncDate === null || cachedNextSyncDate > today)
  ) {
    return;
  }

  const changed = db.transaction(() => {
    let remaining = MAX_OCCURRENCES_PER_BATCH;
    const cycles = db.query<RecurringRow, [string, number]>(
      "SELECT * FROM recurring_expenses WHERE active = 1 AND next_date <= ? ORDER BY next_date, id LIMIT ?",
    ).all(today, MAX_OCCURRENCES_PER_BATCH);
    for (const cycle of cycles) {
      const collected = collectDue(cycle, today, remaining);
      remaining -= collected;
      if (collected > 0) {
        db.query("UPDATE recurring_expenses SET version = version + 1 WHERE id = ?").run(cycle.id);
      }
      if (remaining === 0) break;
    }
    const changed = remaining < MAX_OCCURRENCES_PER_BATCH;
    const generated = generatePending();
    refreshRecurringScheduleCache();
    return generated || changed;
  }).immediate();
  if (changed) broadcastDataChanged("expenses");
}

export function createRecurringExpense(expense: CreateExpenseRequest): void {
  checkPendingSettlement();
  validateExpenseUsers(expense);
  validateExpenseCategory(expense.category_id);
  const cycle = db.query<RecurringRow, [number, number, string, string, string, number]>(`
    INSERT INTO recurring_expenses (paid_by, amount_cents, title, first_date, next_date, category_id)
    VALUES (?, ?, ?, ?, ?, ?) RETURNING *
  `).get(expense.paid_by, expense.amount_cents, expense.title, expense.date, expense.date, expense.category_id)!;
  insertRecurringExpenseShares(cycle.id, expense.shares);
  collectDue(cycle, recurringToday());
  generatePending();
  invalidateRecurringScheduleCache();
}

function insertRecurringExpenseShares(id: number, [firstShare, secondShare]: ExpenseDetails["shares"]): void {
  db.query(`
    INSERT INTO recurring_expense_shares (recurring_expense_id, user_id, amount_cents)
    VALUES (?, ?, ?), (?, ?, ?)
  `).run(
    id,
    firstShare.user_id,
    firstShare.amount_cents,
    id,
    secondShare.user_id,
    secondShare.amount_cents,
  );
}

export function getRecurringExpenses(): RecurringExpense[] {
  return db.transaction(() => {
    const rows = db.query<RecurringRow & { paid_by_name: string; pending_count: number; category_name: string | null }, []>(`
      SELECT r.*, u.name AS paid_by_name, c.name AS category_name,
        COALESCE(p.pending_count, 0) AS pending_count
      FROM recurring_expenses r
      JOIN users u ON u.id = r.paid_by
      LEFT JOIN categories c ON c.id = r.category_id
      LEFT JOIN (
        SELECT recurring_expense_id, COUNT(*) AS pending_count
        FROM recurring_occurrences
        WHERE generated = 0
        GROUP BY recurring_expense_id
      ) p ON p.recurring_expense_id = r.id
      ORDER BY r.active DESC, r.next_date IS NULL, r.next_date, r.id
    `).all();
    if (rows.length === 0) return [];
    const allShares = db.query<ExpenseShareAmount & { recurring_expense_id: number }, []>(
      "SELECT recurring_expense_id, user_id, amount_cents FROM recurring_expense_shares ORDER BY recurring_expense_id, user_id",
    ).all();
    const sharesByCycle = new Map<number, ExpenseShareAmount[]>();
    for (const share of allShares) {
      const list = sharesByCycle.get(share.recurring_expense_id);
      const entry = { user_id: share.user_id, amount_cents: share.amount_cents };
      if (list) list.push(entry);
      else sharesByCycle.set(share.recurring_expense_id, [entry]);
    }
    return rows.map((row) => {
      const shares = sharesByCycle.get(row.id);
      if (!shares || shares.length !== 2) {
        throw new Error("Niepoprawny podział wydatku cyklicznego.");
      }
      const pair: ExpenseDetails["shares"] = [shares[0]!, shares[1]!];
      return { ...row, active: Boolean(row.active), shares: pair };
    });
  })();
}

function setRecurringExpenseActive(cycle: RecurringRow, active: boolean): void {
  if (Boolean(cycle.active) === active) return;
  const today = recurringToday();
  if (active) {
    let date = cycle.next_date;
    if (date !== null && date < today) {
      date = nextMonthlyDate(cycle.first_date, today, false);
      if (date !== null && date < today) date = nextMonthlyDate(cycle.first_date, today);
    }
    db.query("UPDATE recurring_expenses SET active = 1, next_date = ?, version = version + 1 WHERE id = ?").run(date, cycle.id);
    collectDue({ ...cycle, next_date: date }, today);
  } else {
    queueDueBeforeScheduleChange(cycle, today);
    db.query("UPDATE recurring_expenses SET active = 0, version = version + 1 WHERE id = ?").run(cycle.id);
  }
  generatePending();
}

function queueDueBeforeScheduleChange(cycle: RecurringRow, today: string): void {
  collectDue(cycle, today);
  const backlog = db.query("SELECT id FROM recurring_expenses WHERE id = ? AND next_date <= ?").get(cycle.id, today);
  if (backlog) {
    throw new ValidationError("Trwa naliczanie zaległych wydatków cyklicznych. Spróbuj ponownie za chwilę.");
  }
}

function editRecurringExpense(cycle: RecurringRow, details: ExpenseDetails, version: number, nextDate: string | undefined): void {
  const today = recurringToday();
  validateExpenseUsers(details);
  validateExpenseCategory(details.category_id);

  const result = db.query(`
    UPDATE recurring_expenses SET title = ?, category_id = ?, paid_by = ?, amount_cents = ?, version = version + 1
    WHERE id = ? AND version = ?
  `).run(details.title, details.category_id, details.paid_by, details.amount_cents, cycle.id, version);
  if (result.changes === 0) {
    throw new ConflictError("Dane cyklu zmieniły się od otwarcia formularza.");
  }

  if (nextDate !== undefined) {
    if (nextDate < today) {
      throw new ValidationError("Następna data cyklu nie może być wcześniejsza niż dziś.");
    }
    if (cycle.active && cycle.next_date !== nextDate) queueDueBeforeScheduleChange(cycle, today);
    const occurrence = db.query("SELECT 1 FROM recurring_occurrences WHERE recurring_expense_id = ? AND date = ?").get(cycle.id, nextDate);
    if (occurrence) {
      throw new ValidationError("Cykl ma już wystąpienie na wybrany dzień. Wybierz inną datę.");
    }
    db.query("UPDATE recurring_expenses SET first_date = ?, next_date = ? WHERE id = ?").run(nextDate, nextDate, cycle.id);
  }

  db.query("DELETE FROM recurring_expense_shares WHERE recurring_expense_id = ?").run(cycle.id);
  insertRecurringExpenseShares(cycle.id, details.shares);

  if (nextDate !== undefined && cycle.active) {
    collectDue({ ...cycle, first_date: nextDate, next_date: nextDate }, today);
    generatePending();
  }
}

export function updateRecurringExpense(id: number, input: unknown): boolean {
  const data = parseExpenseObject(input);
  return db.transaction(() => {
    checkPendingSettlement();
    const cycle = db.query<RecurringRow, [number]>("SELECT * FROM recurring_expenses WHERE id = ?").get(id);
    if (!cycle) return false;
    if ("active" in data) {
      if (typeof data.active !== "boolean" || Object.keys(data).length !== 1) {
        throw new ValidationError("Podaj sam stan aktywności cyklu.");
      }
      setRecurringExpenseActive(cycle, data.active);
    } else {
      const nextDate = "next_date" in data ? parseExpenseDate(data.next_date) : undefined;
      editRecurringExpense(cycle, parseExpenseDetails(data), parseExpenseVersion(data.version), nextDate);
    }
    invalidateRecurringScheduleCache();
    return true;
  }).immediate();
}

export function deleteRecurringExpense(id: number): boolean {
  return db.transaction(() => {
    checkPendingSettlement();
    const deleted = db.query("DELETE FROM recurring_expenses WHERE id = ?").run(id).changes > 0;
    if (deleted) invalidateRecurringScheduleCache();
    return deleted;
  }).immediate();
}
