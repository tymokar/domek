import type { Expense, ExpenseShare, ExpenseWithShares } from "@/shared/types";
import { db } from "../db";

// Load only shares from the same group of expenses.
export function withShares(expenses: Expense[], settlementId: number | null): ExpenseWithShares[] {
  if (expenses.length === 0) return [];
  const shares = db.query<ExpenseShare, [number | null]>(`
    SELECT expense_shares.* FROM expense_shares
    JOIN expenses ON expenses.id = expense_shares.expense_id
    WHERE expenses.settlement_id IS ?
  `).all(settlementId);
  const byExpense = new Map<number, ExpenseShare[]>();
  for (const share of shares) {
    const group = byExpense.get(share.expense_id) ?? [];
    group.push(share);
    byExpense.set(share.expense_id, group);
  }
  return expenses.map(expense => ({ ...expense, shares: byExpense.get(expense.id) ?? [] }));
}
