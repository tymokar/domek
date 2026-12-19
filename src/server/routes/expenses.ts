import {
  ConflictError,
  type Expense,
  type ExpenseShare,
  type ExpenseWithShares,
  ValidationError,
} from "../../shared/types";
import { db } from "../db";
import {
  insertExpense,
  insertExpenseShares,
  parseExpense,
  parseExpenseDate,
  parseExpenseDetails,
  parseExpenseObject,
  parseExpenseVersion,
  validateExpenseCategory,
  validateExpenseUsers,
} from "../expense-write";
import { createRecurringExpense } from "./recurring-expenses";
import { withShares } from "./shares";
import { checkPendingSettlement } from "../settlement-lock";

export function getExpenses() {
  return db.transaction(() => {
    const rows = db.query<Expense, []>(
      `SELECT expenses.*, users.name AS paid_by_name, categories.name AS category_name
       FROM expenses JOIN users ON expenses.paid_by = users.id
       LEFT JOIN categories ON categories.id = expenses.category_id
       WHERE expenses.settlement_id IS NULL ORDER BY expenses.date DESC, expenses.id DESC`,
    ).all();
    return withShares(rows, null);
  })();
}

export function addExpense(input: unknown) {
  const expense = parseExpense(input);
  const result = db.transaction(() => {
    checkPendingSettlement();
    if (expense.repeat_monthly) {
      createRecurringExpense(expense);
    } else {
      insertExpense(expense);
    }
  }).immediate();
  return result;
}

export function updateExpense(id: number, input: unknown): boolean {
  const data = parseExpenseObject(input);
  const version = parseExpenseVersion(data.version);
  const expense = parseExpenseDetails(data);
  const date = parseExpenseDate(data.date);

  return db.transaction(() => {
    checkPendingSettlement();
    const existing = db.query<{ settlement_id: number | null }, [number]>(
      "SELECT settlement_id FROM expenses WHERE id = ?",
    ).get(id);
    if (!existing) return false;
    if (existing.settlement_id !== null) {
      throw new ValidationError("Nie można edytować wydatku należącego do rozliczenia.");
    }
    validateExpenseUsers(expense);
    validateExpenseCategory(expense.category_id);
    const result = db.query(`
      UPDATE expenses SET title = ?, category_id = ?, paid_by = ?, amount_cents = ?, date = ?, version = version + 1
      WHERE id = ? AND version = ?
    `).run(expense.title, expense.category_id, expense.paid_by, expense.amount_cents, date, id, version);
    if (result.changes === 0) {
      throw new ConflictError("Dane wydatku zmieniły się od otwarcia formularza.");
    }
    db.query("DELETE FROM expense_shares WHERE expense_id = ?").run(id);
    insertExpenseShares(id, expense.shares);
    return true;
  }).immediate();
}

export function getExpenseById(id: number): ExpenseWithShares | null {
  return db.transaction(() => {
    const row = db.query<Expense, [number]>(
      `SELECT expenses.*, users.name AS paid_by_name, categories.name AS category_name
       FROM expenses JOIN users ON expenses.paid_by = users.id
       LEFT JOIN categories ON categories.id = expenses.category_id
       WHERE expenses.id = ? AND expenses.settlement_id IS NULL`,
    ).get(id);
    if (!row) return null;
    const shares = db.query<ExpenseShare, [number]>(
      "SELECT expense_id, user_id, amount_cents FROM expense_shares WHERE expense_id = ?",
    ).all(id);
    return { ...row, shares };
  })();
}

export function deleteExpense(id: number): boolean {
  return db.transaction(() => {
    checkPendingSettlement();
    const expense = db.query<{ settlement_id: number | null }, [number]>(
      "SELECT settlement_id FROM expenses WHERE id = ?",
    ).get(id);
    if (!expense) return false;
    if (expense.settlement_id !== null) {
      throw new ValidationError("Nie można usunąć wydatku należącego do rozliczenia.");
    }
    return db.query("DELETE FROM expenses WHERE id = ? AND settlement_id IS NULL").run(id).changes > 0;
  }).immediate();
}
