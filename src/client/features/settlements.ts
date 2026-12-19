import { api } from "../lib/api";
import type {
  ExpenseWithShares,
  CancelSettlement,
  ConfirmSettlement,
  NewSettlement,
  Settlement,
  SettlementSummary,
} from "@/shared/types";

const monthFormatter = new Intl.DateTimeFormat("pl-PL", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatMonth(date: string) {
  return monthFormatter.format(new Date(`${date}T00:00:00Z`));
}

export function settlementTitle(settlement: SettlementSummary) {
  const startMonth = formatMonth(settlement.first_expense_date);
  const endMonth = formatMonth(settlement.last_expense_date);
  return startMonth === endMonth ? startMonth : `${startMonth} - ${endMonth}`;
}

export async function getSettlementExpenses(id: number): Promise<ExpenseWithShares[]> {
  const response = await api(`/api/settlements/${id}/expenses`);
  return response.json();
}

export async function createSettlement(input: NewSettlement): Promise<void> {
  await api("/api/settlements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function getSettlements(): Promise<SettlementSummary[]> {
  const response = await api("/api/settlements");
  return response.json();
}

export async function getLatestSettlement(): Promise<SettlementSummary | null> {
  const response = await api("/api/settlements?limit=1");
  const list: SettlementSummary[] = await response.json();
  return list[0] ?? null;
}

export async function getPendingSettlement(): Promise<Settlement | null> {
  const response = await api("/api/settlements/pending");
  return response.json();
}

export async function confirmSettlement(
  id: number,
  input: ConfirmSettlement,
): Promise<void> {
  await api(`/api/settlements/${id}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function cancelSettlement(
  id: number,
  input: CancelSettlement,
): Promise<void> {
  await api(`/api/settlements/${id}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function deleteSettlement(id: number): Promise<void> {
  await api(`/api/settlements/${id}`, {
    method: "DELETE",
  });
}
