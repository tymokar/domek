import type { RecurringExpense, UpdateRecurringExpenseRequest } from "@/shared/types";
import { api } from "@/client/lib/api";

export async function getRecurringExpenses(): Promise<RecurringExpense[]> {
  const response = await api("/api/recurring-expenses");
  return response.json();
}

export function updateRecurringExpense(id: number, update: UpdateRecurringExpenseRequest): Promise<void> {
  return patchRecurringExpense(id, update);
}

export function setRecurringExpenseActive({ id, active }: { id: number; active: boolean }): Promise<void> {
  return patchRecurringExpense(id, { active });
}

async function patchRecurringExpense(id: number, update: UpdateRecurringExpenseRequest | { active: boolean }): Promise<void> {
  await api(`/api/recurring-expenses/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(update),
  });
}

export async function deleteRecurringExpense(id: number): Promise<void> {
  await api(`/api/recurring-expenses/${id}`, { method: "DELETE" });
}
