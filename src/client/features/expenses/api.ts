import { api } from "@/client/lib/api";
import type { CreateExpenseRequest, ExpenseWithShares, UpdateExpenseRequest } from "@/shared/types";

export async function getExpense(id: number): Promise<ExpenseWithShares> {
  const response = await api(`/api/expenses/${id}`);
  return response.json();
}

export async function createExpense(expense: CreateExpenseRequest): Promise<void> {
  await api("/api/expenses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(expense),
  });
}

export async function deleteExpense(id: number): Promise<void> {
  await api(`/api/expenses/${id}`, {
    method: "DELETE",
  });
}

export async function updateExpense(id: number, expense: UpdateExpenseRequest): Promise<void> {
  await api(`/api/expenses/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(expense),
  });
}
