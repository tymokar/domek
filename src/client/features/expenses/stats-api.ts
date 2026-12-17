import type { ExpenseStats, ExpenseStatsFilter, ExpenseStatsPeriods } from "@/shared/types";
import { api } from "@/client/lib/api";

export async function getExpenseStatsPeriods(signal: AbortSignal): Promise<ExpenseStatsPeriods> {
  const response = await api("/api/expense-stats/periods", { signal });
  return response.json();
}

export async function getExpenseStats(filter: ExpenseStatsFilter | undefined, signal: AbortSignal): Promise<ExpenseStats> {
  const params = new URLSearchParams();
  if (filter) {
    if ("month" in filter) params.set("month", filter.month);
    else params.set("settlement", String(filter.settlement));
  }
  const query = params.toString();
  const response = await api(query ? `/api/expense-stats?${query}` : "/api/expense-stats", { signal });
  return response.json();
}
