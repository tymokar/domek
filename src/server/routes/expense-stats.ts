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
import { getPending } from "./settlements";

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

function monthRange(month: string): [string, string] {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const nextYear = m === 12 ? year + 1 : year;
  const nextMonth = m === 12 ? 1 : m + 1;
  return [
    `${month}-01`,
    `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-01`,
  ];
}

export function getExpenseStatsPeriods(): ExpenseStatsPeriods {
  const currentMonth = recurringToday().slice(0, 7);

  return db.transaction(() => {
    const months = db.query<{ month: string }, [string]>(`
      SELECT DISTINCT substr(date, 1, 7) AS month FROM expenses
      UNION SELECT ?
      ORDER BY month DESC
    `).all(currentMonth).map(({ month }) => month);
    const settlements = db.query<{ id: number; first_expense_date: string; last_expense_date: string }, []>(`
      SELECT
        s.id,
        MIN(e.date) AS first_expense_date,
        MAX(e.date) AS last_expense_date
      FROM settlements s
      JOIN expenses e ON e.settlement_id = s.id
      WHERE s.confirmed_at IS NOT NULL
      GROUP BY s.id
      ORDER BY s.confirmed_at DESC, s.id ASC
    `).all();

    return { current_month: currentMonth, months, settlements };
  })();
}

export function getExpenseStats(params: URLSearchParams): ExpenseStats | null {
  const filter = parseFilter(params);

  return db.transaction(() => {
    let condition: string;
    let queryParams: (string | number)[];
    if ("month" in filter) {
      condition = "e.date >= ? AND e.date < ?";
      queryParams = monthRange(filter.month);
    } else if (filter.settlement === "current") {
      const pendingId = getPending()?.id;
      if (pendingId !== undefined) {
        condition = "e.settlement_id IS NULL OR e.settlement_id = ?";
        queryParams = [pendingId];
      } else {
        condition = "e.settlement_id IS NULL";
        queryParams = [];
      }
    } else {
      const settlement = db.query<{ id: number }, [number]>(`
        SELECT s.id
        FROM settlements s
        WHERE s.id = ? AND s.confirmed_at IS NOT NULL
          AND EXISTS (SELECT 1 FROM expenses e WHERE e.settlement_id = s.id)
      `).get(filter.settlement);
      if (!settlement) return null;

      condition = "e.settlement_id = ?";
      queryParams = [filter.settlement];
    }

    const categories = db.query<ExpenseCategoryTotal, (string | number)[]>(`
      SELECT e.category_id AS id, c.name, SUM(e.amount_cents) AS amount_cents
      FROM expenses e
      LEFT JOIN categories c ON c.id = e.category_id
      WHERE ${condition}
      GROUP BY e.category_id
      ORDER BY amount_cents DESC, e.category_id
    `).all(...queryParams);

    const contributions = db.query<ExpenseContribution, (string | number)[]>(`
      WITH scoped_expenses AS (
        SELECT e.id, e.paid_by, e.amount_cents
        FROM expenses e
        WHERE ${condition}
      ),
      paid_totals AS (
        SELECT paid_by AS user_id, SUM(amount_cents) AS paid_cents
        FROM scoped_expenses
        GROUP BY paid_by
      ),
      share_totals AS (
        SELECT s.user_id, SUM(s.amount_cents) AS share_cents
        FROM expense_shares s
        JOIN scoped_expenses e ON e.id = s.expense_id
        GROUP BY s.user_id
      )
      SELECT u.id, u.name,
        COALESCE(p.paid_cents, 0) AS paid_cents,
        COALESCE(sh.share_cents, 0) AS share_cents
      FROM users u
      LEFT JOIN paid_totals p ON p.user_id = u.id
      LEFT JOIN share_totals sh ON sh.user_id = u.id
      ORDER BY u.id
    `).all(...queryParams);

    return {
      total_cents: categories.reduce((total, category) => total + category.amount_cents, 0),
      categories,
      contributions,
    };
  })();
}
