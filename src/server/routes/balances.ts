import type { UserBalance } from "@/shared/types";
import { db } from "../db";

export function getBalances() {
  return db
    .query<UserBalance, []>(
      `SELECT
        id,
        (
          COALESCE(
            (
              SELECT SUM(amount_cents)
              FROM expenses
              WHERE paid_by = users.id
                AND settlement_id IS NULL
            ),
            0
          )
          - COALESCE(
            (
              SELECT SUM(expense_shares.amount_cents)
              FROM expense_shares
              JOIN expenses ON expenses.id = expense_shares.expense_id
              WHERE expense_shares.user_id = users.id 
                AND expenses.settlement_id IS NULL
            ),
            0
          )
        ) as balance_cents
      FROM users`,
    )
    .all();
}
