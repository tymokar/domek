import {
  ValidationError,
  type Expense,
  type CancelSettlement,
  type ConfirmSettlement,
  type NewSettlement,
  type Settlement,
  type SettlementSummary,
} from "@/shared/types";
import { db } from "../db";
import { getBalances } from "./balances";
import { withShares } from "./shares";
import { recurringToday } from "./recurring-expenses";
import { checkPendingSettlement } from "../settlement-lock";

export function getSettlementExpenses(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ValidationError("Niepoprawne ID rozliczenia.");
  }
  return db.transaction(() => {
    if (!db.query("SELECT id FROM settlements WHERE id = ?").get(id)) return null;
    const rows = db.query<Expense, [number]>(`
      SELECT e.*, u.name AS paid_by_name, c.name AS category_name FROM expenses e
      JOIN users u ON u.id = e.paid_by
      LEFT JOIN categories c ON c.id = e.category_id WHERE e.settlement_id = ?
      ORDER BY e.date DESC, e.id DESC
    `).all(id);
    return withShares(rows, id);
  })();
}

function parseCreation(input: unknown): NewSettlement {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ValidationError("Dane roliczenia muszą być obiektem.");
  }
  if (
    !("requested_by" in input) ||
    typeof input.requested_by !== "number" ||
    !Number.isSafeInteger(input.requested_by) ||
    input.requested_by <= 0
  ) {
    throw new ValidationError(
      "Osoba wysyłająca rozliczenie nie jest poprawna.",
    );
  }

  if (!("expected_amount_cents" in input) || typeof input.expected_amount_cents !== "number" ||
      !Number.isSafeInteger(input.expected_amount_cents) || input.expected_amount_cents <= 0) {
    throw new ValidationError("Podaj oczekiwaną kwotę rozliczenia w groszach.");
  }
  return { requested_by: input.requested_by, expected_amount_cents: input.expected_amount_cents };
}

function parseConfirmation(input: unknown): ConfirmSettlement {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ValidationError("Dane roziczenia muszą być obiektem.");
  }
  if (
    !("confirmed_by" in input) ||
    typeof input.confirmed_by !== "number" ||
    !Number.isSafeInteger(input.confirmed_by) ||
    input.confirmed_by <= 0
  ) {
    throw new ValidationError(
      "Osoba wysyłająca rozliczenie nie jest poprawna.",
    );
  }

  return { confirmed_by: input.confirmed_by };
}

export function addSettlement(input: unknown) {
  const settlement = parseCreation(input);
  return db.transaction(() => {
    const requestingUser = db
      .query("SELECT id FROM users WHERE id = ?")
      .get(settlement.requested_by);
    if (!requestingUser)
      throw new ValidationError("Osoba wysyłająca rozliczenie nie istnieje");
    const pendingSettlements = getPending();
    if (pendingSettlements)
      throw new ValidationError(
        "W jednym momencie może istnieć tylko jedno rozliczenie",
      );
    const recurringBacklog = db.query(`
      SELECT 1 FROM recurring_expenses WHERE active = 1 AND next_date <= ?
      UNION ALL
      SELECT 1 FROM recurring_occurrences WHERE generated = 0
      LIMIT 1
    `).get(recurringToday());
    if (recurringBacklog) {
      throw new ValidationError("Trwa naliczanie zaległych wydatków cyklicznych. Spróbuj ponownie za chwilę.");
    }
    const userBalance = getBalances().find(
      (balance) => balance.id === settlement.requested_by,
    );
    if (!userBalance)
      throw new ValidationError("Nie znaleziono balansu użytkownika");
    if (userBalance.balance_cents >= 0)
      throw new ValidationError(
        "Tylko zadłużona osoba może wysłać rozliczenie",
      );
    const amount_cents = Math.abs(userBalance.balance_cents);
    if (amount_cents !== settlement.expected_amount_cents) {
      throw new ValidationError("Saldo zmieniło się. Sprawdź aktualną kwotę i ponów rozliczenie.");
    }
    const createdSettlement = db
      .query<{ id: number }, [number, number]>(
        "INSERT INTO settlements (requested_by, amount_cents) VALUES (?, ?) RETURNING id",
      )
      .get(settlement.requested_by, amount_cents)!;
    db.query(
      "UPDATE expenses SET settlement_id = ? WHERE settlement_id IS NULL",
    ).run(createdSettlement.id);
  }).immediate();
}

export function getPending(): Settlement | null {
  return db
    .query<Settlement, []>("SELECT * from settlements WHERE confirmed_at IS NULL")
    .get();
}

export function confirmSettlement(id: number, input: unknown) {
  const confirmation = parseConfirmation(input);

  if (!Number.isSafeInteger(id) || id <= 0)
    throw new ValidationError("Niepoprawne ID rozliczenia.");

  return db.transaction(() => {
    const confirmingUser = db
      .query("SELECT id FROM users WHERE id = ?")
      .get(confirmation.confirmed_by);

    if (!confirmingUser)
      throw new ValidationError("Osoba potwierdzająca nie istnieje.");

    const settlement = db
      .query<Settlement, [number]>("SELECT * FROM settlements WHERE id = ?")
      .get(id);

    if (!settlement) throw new ValidationError("Rozliczenie nie istnieje.");

    if (settlement.confirmed_at !== null)
      throw new ValidationError("Rozliczenie zostało już potwierdzone.");

    if (settlement.requested_by === confirmation.confirmed_by)
      throw new ValidationError(
        "Tylko odbiorca pieniędzy może potwierdzić rozliczenie.",
      );

    db.query(
      "UPDATE settlements SET confirmed_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(id);
  }).immediate();
}

function parseCancellation(input: unknown): CancelSettlement {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ValidationError(
      "Dane anulowania rozliczenia muszą być obiektem.",
    );
  }
  if (
    !("cancelled_by" in input) ||
    typeof input.cancelled_by !== "number" ||
    !Number.isSafeInteger(input.cancelled_by) ||
    input.cancelled_by <= 0
  ) {
    throw new ValidationError("Osoba anulująca rozliczenie nie jest poprawna.");
  }

  return { cancelled_by: input.cancelled_by };
}

export function cancelSettlement(id: number, input: unknown) {
  const cancellation = parseCancellation(input);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ValidationError("Niepoprawne ID rozliczenia.");
  }

  return db.transaction(() => {
    const cancellingUser = db
      .query("SELECT id FROM users WHERE id = ?")
      .get(cancellation.cancelled_by);

    if (!cancellingUser) {
      throw new ValidationError("Osoba anulująca rozliczenie nie istnieje.");
    }

    const settlement = db
      .query<Settlement, [number]>("SELECT * FROM settlements WHERE id = ?")
      .get(id);

    if (!settlement) throw new ValidationError("Rozliczenie nie istnieje.");
    if (settlement.confirmed_at !== null) {
      throw new ValidationError(
        "Nie można anulować potwierdzonego rozliczenia.",
      );
    }

    db.query(
      "UPDATE expenses SET settlement_id = NULL WHERE settlement_id = ?",
    ).run(id);
    db.query("DELETE FROM settlements WHERE id = ?").run(id);
  }).immediate();
}

export function getSettlements(limit?: number) {
  if (limit !== undefined) {
    if (!Number.isSafeInteger(limit) || limit <= 0) {
      throw new ValidationError("Niepoprawny limit rozliczeń.");
    }
    return db
      .query<SettlementSummary, [number]>(
        `
        WITH latest AS (
          SELECT s.*
          FROM settlements s
          WHERE s.confirmed_at IS NOT NULL
            AND EXISTS (SELECT 1 FROM expenses e WHERE e.settlement_id = s.id)
          ORDER BY s.confirmed_at DESC, s.id ASC
          LIMIT ?
        )
        SELECT
          s.*,
          u.name AS requested_by_name,
          MIN(e.date) AS first_expense_date,
          MAX(e.date) AS last_expense_date,
          COUNT(e.id) AS expense_count
        FROM latest s
        JOIN expenses e ON e.settlement_id = s.id
        JOIN users u ON u.id = s.requested_by
        GROUP BY s.id
        ORDER BY s.confirmed_at DESC, s.id ASC
      `,
      )
      .all(limit);
  }
  const rows = db
    .query<SettlementSummary, []>(
      `
      SELECT
        s.*,
        u.name AS requested_by_name,
        MIN(e.date) AS first_expense_date,
        MAX(e.date) AS last_expense_date,
        COUNT(e.id) AS expense_count
      FROM settlements s
      JOIN expenses e ON e.settlement_id = s.id
      JOIN users u ON u.id = s.requested_by
      WHERE s.confirmed_at IS NOT NULL
      GROUP BY s.id
      ORDER BY s.confirmed_at DESC, s.id ASC

    `,
    )
    .all();
  return rows;
}

export function deleteSettlement(id: number): boolean {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ValidationError("Niepoprawne ID rozliczenia");
  }
  return db.transaction(() => {
    checkPendingSettlement();
    const settlement = db.query<Settlement, [number]>("SELECT * FROM settlements WHERE id = ?").get(id);
    if (!settlement) return false;
    if (settlement.confirmed_at === null) {
      throw new ValidationError("Oczekujące rozliczenie należy anulować, aby zachować wydatki.");
    }
    db.query(`DELETE FROM expenses WHERE settlement_id = ? `).run(id);
    const result = db.query("DELETE FROM settlements WHERE id = ?").run(id);
    return result.changes > 0;
  }).immediate();
}
