import type { Dashboard } from "../../shared/types";
import { db } from "../db";
import { getExpenses } from "./expenses";
import { getBalances } from "./balances";
import { getPending } from "./settlements";

export function getDashboard(): Dashboard {
  return db.transaction(() => ({
    expenses: getExpenses(),
    balances: getBalances(),
    pendingSettlement: getPending(),
  }))();
}
