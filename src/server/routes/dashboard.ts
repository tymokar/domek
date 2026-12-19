import type { Dashboard, UserBalance } from "../../shared/types";
import { db } from "../db";
import { getExpenses } from "./expenses";
import { getUsers } from "./users";
import { getPending } from "./settlements";

export function getDashboard(): Dashboard {
  return db.transaction(() => {
    const expenses = getExpenses();
    const users = getUsers();
    const balanceByUser = new Map<number, number>(users.map((user) => [user.id, 0]));
    for (const expense of expenses) {
      balanceByUser.set(
        expense.paid_by,
        (balanceByUser.get(expense.paid_by) ?? 0) + expense.amount_cents,
      );
      for (const share of expense.shares) {
        balanceByUser.set(
          share.user_id,
          (balanceByUser.get(share.user_id) ?? 0) - share.amount_cents,
        );
      }
    }
    const balances: UserBalance[] = users.map((user) => ({
      id: user.id,
      balance_cents: balanceByUser.get(user.id) ?? 0,
    }));
    return {
      expenses,
      balances,
      pendingSettlement: getPending(),
    };
  })();
}
