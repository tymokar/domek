import type { Expense, ExpenseShare, ExpenseWithShares } from "@/shared/types";
import { db } from "../db";

// Load only shares from the same group of expenses.
export function withShares(expenses: Expense[], settlementId: number | null): ExpenseWithShares[] {
  if (expenses.length === 0) return [];
  const shares = settlementId === null
    ? db.query<ExpenseShare, []>(`
        SELECT expense_shares.* FROM expense_shares
        JOIN expenses ON expenses.id = expense_shares.expense_id
        WHERE expenses.settlement_id IS NULL
      `).all()
    : db.query<ExpenseShare, [number]>(`
        SELECT expense_shares.* FROM expense_shares
        JOIN expenses ON expenses.id = expense_shares.expense_id
        WHERE expenses.settlement_id = ?
      `).all(settlementId);
  const byExpense = new Map<number, ExpenseShare[]>();
  for (const share of shares) {
    const group = byExpense.get(share.expense_id);
    if (group) group.push(share);
    else byExpense.set(share.expense_id, [share]);
  }
  return expenses.map(expense => ({ ...expense, shares: byExpense.get(expense.id) ?? [] }));
}
