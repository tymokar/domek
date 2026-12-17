import {
  ValidationError,
  type ExpenseCategoryTotal,
  type ExpenseContribution,
  type ExpenseStats,
  type ExpenseStatsFilter,
  type ExpenseStatsPeriods,
} from "@/shared/types";
import { db } from "../db";
import { recurringToday } from "./recurring-expenses";
import { getPending, getSettlements } from "./settlements";

function parseFilter(params: URLSearchParams): ExpenseStatsFilter {
  const month = params.get("month");
  const settlement = params.get("settlement");
  if (month !== null && settlement !== null) {
    throw new ValidationError("Wybierz miesiąc albo okres rozliczeniowy.");
  }
  if (settlement !== null) {
    if (settlement === "current") return { settlement };
    const id = Number(settlement);
    if (!/^[1-9]\d*$/.test(settlement) || !Number.isSafeInteger(id)) {
      throw new ValidationError("Niepoprawny okres rozliczeniowy.");
    }
    return { settlement: id };
  }
  if (month !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new ValidationError("Podaj miesiąc w formacie RRRR-MM.");
  }
  return { month: month ?? recurringToday().slice(0, 7) };
}

export function getExpenseStatsPeriods(): ExpenseStatsPeriods {
  const currentMonth = recurringToday().slice(0, 7);

  return db.transaction(() => {
    const months = db.query<{ month: string }, [string]>(`
      SELECT substr(date, 1, 7) AS month FROM expenses
      UNION SELECT ?
      ORDER BY month DESC
    `).all(currentMonth).map(({ month }) => month);
    const settlements = getSettlements().map(({ id, first_expense_date, last_expense_date }) =>
      ({ id, first_expense_date, last_expense_date }),
    );

    return { current_month: currentMonth, months, settlements };
  })();
}

export function getExpenseStats(params: URLSearchParams): ExpenseStats | null {
  const filter = parseFilter(params);

  return db.transaction(() => {
    let condition: string;
    let value: string | number | null;
    if ("month" in filter) {
      condition = "substr(e.date, 1, 7) = ?";
      value = filter.month;
    } else if (filter.settlement === "current") {
      condition = "e.settlement_id IS NULL OR e.settlement_id = ?";
      value = getPending()?.id ?? null;
    } else {
      const settlement = db.query<{ id: number }, [number]>(`
        SELECT s.id
        FROM settlements s
        WHERE s.id = ? AND s.confirmed_at IS NOT NULL
          AND EXISTS (SELECT 1 FROM expenses e WHERE e.settlement_id = s.id)
      `).get(filter.settlement);
      if (!settlement) return null;

      condition = "e.settlement_id = ?";
      value = filter.settlement;
    }

    const categories = db.query<ExpenseCategoryTotal, [string | number | null]>(`
      SELECT e.category_id AS id, c.name, SUM(e.amount_cents) AS amount_cents
      FROM expenses e
      LEFT JOIN categories c ON c.id = e.category_id
      WHERE ${condition}
      GROUP BY e.category_id
      ORDER BY amount_cents DESC, e.category_id
    `).all(value);

    const contributions = db.query<ExpenseContribution, [string | number | null]>(`
      WITH scoped_expenses AS (
        SELECT e.id, e.paid_by, e.amount_cents
        FROM expenses e
        WHERE ${condition}
      )
      SELECT u.id, u.name,
        COALESCE((
          SELECT SUM(e.amount_cents)
          FROM scoped_expenses e
          WHERE e.paid_by = u.id
        ), 0) AS paid_cents,
        COALESCE((
          SELECT SUM(s.amount_cents)
          FROM expense_shares s
          JOIN scoped_expenses e ON e.id = s.expense_id
          WHERE s.user_id = u.id
        ), 0) AS share_cents
      FROM users u
      ORDER BY u.id
    `).all(value);

    return {
      total_cents: categories.reduce((total, category) => total + category.amount_cents, 0),
      categories,
      contributions,
    };
  })();
}
