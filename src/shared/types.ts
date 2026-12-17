// Users and categories
export type User = {
  id: number;
  name: string;
};

export type Category = {
  id: number;
  name: string;
};

// Expense data returned by the API
type ExpenseFields = {
  title: string;
  paid_by: number;
  amount_cents: number;
  category_id: number | null;
};

type ExpenseSummary = ExpenseFields & {
  id: number;
  version: number;
  paid_by_name: string;
  category_name: string | null;
};

export type Expense = ExpenseSummary & {
  date: string;
  settlement_id: number | null;
};

export type ExpenseShareAmount = {
  user_id: number;
  amount_cents: number;
};

export type ExpenseShare = ExpenseShareAmount & {
  expense_id: number;
};

export type ExpenseWithShares = Expense & { shares: ExpenseShare[] };

type ExpenseShares = [ExpenseShareAmount, ExpenseShareAmount];

export type RecurringExpense = ExpenseSummary & {
  first_date: string;
  next_date: string | null;
  active: boolean;
  pending_count: number;
  shares: ExpenseShares;
};

// Expense data used when saving
export type ExpenseDetails = ExpenseFields & { shares: ExpenseShares };

export type DatedExpenseDetails = ExpenseDetails & { date: string };

export type CreateExpenseRequest = DatedExpenseDetails & {
  category_id: number;
  repeat_monthly?: boolean;
};

export type UpdateExpenseRequest = DatedExpenseDetails & { version: number };

export type UpdateRecurringExpenseRequest = ExpenseDetails & {
  version: number;
  next_date?: string;
  active?: never;
};

// Settlements
export type Settlement = {
  id: number;
  requested_by: number;
  amount_cents: number;
  created_at: string;
  confirmed_at: string | null;
};

export type SettlementSummary = Settlement & {
  requested_by_name: string;
  first_expense_date: string;
  last_expense_date: string;
  expense_count: number;
};

export type NewSettlement = {
  requested_by: number;
  expected_amount_cents: number;
};

export type ConfirmSettlement = {
  confirmed_by: number;
};

export type CancelSettlement = {
  cancelled_by: number;
};

// Dashboard
export type UserBalance = {
  id: number;
  balance_cents: number;
};

export type Dashboard = {
  expenses: ExpenseWithShares[];
  balances: UserBalance[];
  pendingSettlement: Settlement | null;
};

export type ExpenseStatsFilter =
  | { month: string }
  | { settlement: number | "current" };

export type ExpenseStatsPeriods = {
  current_month: string;
  months: string[];
  settlements: Pick<SettlementSummary, "id" | "first_expense_date" | "last_expense_date">[];
};

export type ExpenseCategoryTotal = {
  id: number | null;
  name: string | null;
  amount_cents: number;
};

export type ExpenseContribution = User & {
  paid_cents: number;
  share_cents: number;
};

export type ExpenseStats = {
  total_cents: number;
  categories: ExpenseCategoryTotal[];
  contributions: ExpenseContribution[];
};

export class ValidationError extends Error {}
export class ConflictError extends Error {}
