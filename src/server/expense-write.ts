import {
  type CreateExpenseRequest,
  type DatedExpenseDetails,
  type ExpenseDetails,
  type ExpenseShareAmount,
  ValidationError,
} from "../shared/types";
import { MAX_TITLE_LENGTH } from "../shared/limits";
import { db } from "./db";

export function parseExpenseDate(value: unknown): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value) return value;
  }
  throw new ValidationError("Podaj poprawną datę w formacie RRRR-MM-DD.");
}

export function parseExpenseVersion(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new ValidationError("Brak poprawnej wersji wydatku. Odśwież stronę i spróbuj ponownie.");
  }
  return value;
}

export function parseExpenseObject(input: unknown): Record<string, unknown> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ValidationError("Dane wydatku muszą być obiektem.");
  }
  return input as Record<string, unknown>;
}

export function parseExpenseDetails(input: Record<string, unknown>): ExpenseDetails {
  if (typeof input.title !== "string") {
    throw new ValidationError("Tytuł wydatku musi być tekstem.");
  }
  const title = input.title.trim();
  if (title.length > MAX_TITLE_LENGTH) throw new ValidationError(`Tytuł może mieć maksymalnie ${MAX_TITLE_LENGTH} znaków.`);
  if (!title) throw new ValidationError("Tytuł wydatku nie może być pusty.");

  if (
    typeof input.amount_cents !== "number" ||
    !Number.isSafeInteger(input.amount_cents) ||
    input.amount_cents <= 0
  ) {
    throw new ValidationError(
      "Kwota w groszach musi być dodatnią liczbą całkowitą w dozwolonym zakresie.",
    );
  }

  if (
    typeof input.paid_by !== "number" ||
    !Number.isSafeInteger(input.paid_by) ||
    input.paid_by <= 0
  ) {
    throw new ValidationError("Wybierz poprawną osobę płacącą.");
  }

  if (
    input.category_id !== null &&
    (typeof input.category_id !== "number" || !Number.isSafeInteger(input.category_id) || input.category_id <= 0)
  ) {
    throw new ValidationError("Wybierz poprawną kategorię wydatku.");
  }

  const shares: ExpenseShareAmount[] = [];
  let total = 0;
  if (!Array.isArray(input.shares))
    throw new ValidationError("Udziały muszą być tablicą.");

  if (input.shares.length !== 2) {
    throw new ValidationError("Wydatek musi mieć dwa udziały.");
  }

  for (const share of input.shares) {
    if (typeof share !== "object" || share === null) {
      throw new ValidationError("Udział musi być obiektem");
    }
    if (
      !("amount_cents" in share) ||
      typeof share.amount_cents !== "number" ||
      !Number.isSafeInteger(share.amount_cents) ||
      share.amount_cents < 0
    ) {
      throw new ValidationError("Kwota udziału jest niepoprawna");
    }
    if (
      !("user_id" in share) ||
      typeof share.user_id !== "number" ||
      !Number.isSafeInteger(share.user_id) ||
      share.user_id <= 0
    ) {
      throw new ValidationError("Niepoprawny użytkownik udziału");
    }
    total += share.amount_cents;
    shares.push({ user_id: share.user_id, amount_cents: share.amount_cents });
  }

  if (total !== input.amount_cents) {
    throw new ValidationError("Suma udziałów nie jest równa kwocie wydatku.");
  }

  const [firstShare, secondShare] = shares;

  if (!firstShare || !secondShare) {
    throw new ValidationError("Wydatek musi mieć dwa udziały.");
  }
  if (firstShare.user_id === secondShare.user_id) {
    throw new ValidationError("Dwa udziały nie mogą dotyczyć tej samej osoby.");
  }

  return {
    category_id: input.category_id,
    title,
    amount_cents: input.amount_cents,
    paid_by: input.paid_by,
    shares: [firstShare, secondShare],
  };
}

export function parseExpense(input: unknown): CreateExpenseRequest {
  const data = parseExpenseObject(input);
  const details = parseExpenseDetails(data);
  const date = parseExpenseDate(data.date);
  if (details.category_id === null) {
    throw new ValidationError("Wybierz poprawną kategorię wydatku.");
  }
  if ("repeat_monthly" in data && typeof data.repeat_monthly !== "boolean") {
    throw new ValidationError("Powtarzanie wydatku musi być wartością logiczną.");
  }
  return { ...details, category_id: details.category_id, date, repeat_monthly: data.repeat_monthly === true };
}

export function validateExpenseUsers(expense: Pick<ExpenseDetails, "paid_by" | "shares">): void {
  const [firstShare, secondShare] = expense.shares;
  const ids = new Set([expense.paid_by, firstShare.user_id, secondShare.user_id]);
  const rows = db
    .query<{ id: number }, [number, number, number]>(
      "SELECT id FROM users WHERE id IN (?, ?, ?)",
    )
    .all(expense.paid_by, firstShare.user_id, secondShare.user_id);
  const found = new Set(rows.map((row) => row.id));
  if (!found.has(expense.paid_by)) {
    throw new ValidationError("Wybrana osoba płacąca nie istnieje.");
  }
  if (found.size !== ids.size) {
    throw new ValidationError("Użytkownik udziału nie istnieje");
  }
}

export function validateExpenseCategory(categoryId: number | null): void {
  if (categoryId !== null && !db.query("SELECT id FROM categories WHERE id = ?").get(categoryId)) {
    throw new ValidationError("Wybrana kategoria nie istnieje.");
  }
}

export function insertExpenseRow(expense: DatedExpenseDetails): number {
  const createdExpense = db
    .query<{ id: number }, [number, number, string, string, number | null]>(
      `INSERT INTO expenses(paid_by, amount_cents, title, date, category_id)
         VALUES (?, ?, ?, ?, ?)
         RETURNING id`,
    )
    .get(
      expense.paid_by,
      expense.amount_cents,
      expense.title,
      expense.date,
      expense.category_id,
    )!;
  insertExpenseShares(createdExpense.id, expense.shares);
  return createdExpense.id;
}

export function insertExpense(expense: DatedExpenseDetails): number {
  validateExpenseUsers(expense);
  validateExpenseCategory(expense.category_id);
  return insertExpenseRow(expense);
}

export function insertExpenseShares(expenseId: number, [firstShare, secondShare]: ExpenseDetails["shares"]): void {
  db.query(`
    INSERT INTO expense_shares (expense_id, user_id, amount_cents)
    VALUES (?, ?, ?), (?, ?, ?)
  `).run(
    expenseId,
    firstShare.user_id,
    firstShare.amount_cents,
    expenseId,
    secondShare.user_id,
    secondShare.amount_cents,
  );
}
