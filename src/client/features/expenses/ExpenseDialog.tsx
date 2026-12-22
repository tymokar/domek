import { Button } from "@/client/components/Button";
import { Select } from "@/client/components/Select";
import { ApiError } from "@/client/lib/api";
import { MAX_TITLE_LENGTH } from "@/shared/limits";
import type { ExpenseDetails, ExpenseWithShares, RecurringExpense, User } from "@/shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ReceiptText, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toast } from "react-hot-toast";
import { getCategories } from "../categories";
import { createExpense, getExpense, updateExpense } from "./api";
import { ExpenseSplit } from "./ExpenseSplit";
import { getRecurringExpenses, updateRecurringExpense } from "./recurring-api";

type EditExpenseTarget =
  | { mode: "edit"; expense: ExpenseWithShares }
  | { mode: "edit-recurring"; expense: RecurringExpense };

export type ExpenseDialogTarget = { mode: "create" } | EditExpenseTarget;

function getInitialDate(target: ExpenseDialogTarget): string {
  if (target.mode === "edit") return target.expense.date;
  if (target.mode === "edit-recurring") return target.expense.next_date ?? "";

  const today = new Date();
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
}

function toCents(value: string): number {
  return Math.round(Number(value) * 100);
}

function roundPercent(value: number): number {
  return Math.round(value * 100) / 100;
}

function sharesFromPercent(totalCents: number, percent: number, index: 0 | 1 = 0): [string, string] {
  const part = Math.round((totalCents * percent) / 100);
  const rest = totalCents - part;
  return index === 0 ? [String(part / 100), String(rest / 100)] : [String(rest / 100), String(part / 100)];
}

function percentagesFromShares(totalCents: number, firstCents: number): [string, string] {
  if (totalCents <= 0) return ["50", "50"];
  const first = roundPercent((firstCents / totalCents) * 100);
  return [String(first), String(roundPercent(100 - first))];
}

function initialShares(expense: EditExpenseTarget["expense"] | null, [first, second]: [User, User]): [string, string] {
  const shareAmount = (user: User) => {
    const share = expense?.shares.find(entry => entry.user_id === user.id);
    return share ? String(share.amount_cents / 100) : "";
  };
  return [shareAmount(first), shareAmount(second)];
}

function initialPercentages(expense: EditExpenseTarget["expense"] | null, [first]: [User, User]): [string, string] {
  const firstShare = expense?.shares.find(entry => entry.user_id === first.id);
  return expense && firstShare ? percentagesFromShares(expense.amount_cents, firstShare.amount_cents) : ["50", "50"];
}

async function reloadExpense(target: EditExpenseTarget): Promise<EditExpenseTarget> {
  const id = target.expense.id;
  if (target.mode === "edit") {
    try {
      const expense = await getExpense(id);
      return { mode: "edit", expense };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        throw new Error("Ten wydatek nie jest już dostępny do edycji.");
      }
      throw error;
    }
  } else {
    const cycles = await getRecurringExpenses();
    const expense = cycles.find(entry => entry.id === id);
    if (expense) return { mode: "edit-recurring", expense };
  }
  throw new Error("Ten wydatek nie jest już dostępny do edycji.");
}

export function ExpenseDialog({ target: initialTarget, users, onClose }: {
  target: ExpenseDialogTarget;
  users: [User, User];
  onClose: () => void;
}) {
  const [target, setTarget] = useState(initialTarget);
  const isCreating = target.mode === "create";
  const isRecurring = target.mode === "edit-recurring";
  const expense = isCreating ? null : target.expense;
  const title = isCreating ? "Dodaj wydatek" : isRecurring ? "Edytuj wydatek cykliczny" : "Edytuj wydatek";
  const titleId = useId();
  const conflictTitleId = useId();
  const conflictDescriptionId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const conflictDialog = useRef<HTMLDialogElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const saveError = useRef<HTMLParagraphElement>(null);

  const [initialDate, setInitialDate] = useState(() => getInitialDate(target));
  const [amount, setAmount] = useState(expense ? String(expense.amount_cents / 100) : "");
  const [categoryId, setCategoryId] = useState(String(expense?.category_id ?? ""));
  const [shares, setShares] = useState(() => initialShares(expense, users));
  const [percentages, setPercentages] = useState(() => initialPercentages(expense, users));

  const queryClient = useQueryClient();
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
    staleTime: Infinity,
  });
  const categoriesUnavailable = !categories.data?.length;

  const save = useMutation({
    mutationFn: ({ details, date, repeatMonthly }: {
      details: ExpenseDetails;
      date: string;
      repeatMonthly: boolean;
    }) => {
      switch (target.mode) {
        case "create":
          if (details.category_id === null) throw new Error("Wybierz kategorię wydatku.");
          return createExpense({ ...details, category_id: details.category_id, date, repeat_monthly: repeatMonthly });
        case "edit":
          return updateExpense(target.expense.id, { ...details, date, version: target.expense.version });
        case "edit-recurring":
          return updateRecurringExpense(target.expense.id, {
            ...details,
            version: target.expense.version,
            ...(date !== initialDate ? { next_date: date } : {}),
          });
      }
    },
    onSuccess: async () => {
      toast.success(isCreating ? "Dodano nowy wydatek!" : isRecurring ? "Zapisano zmiany w cyklu." : "Zapisano zmiany w wydatku.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        ...(isCreating || isRecurring ? [queryClient.invalidateQueries({ queryKey: ["recurring-expenses"] })] : []),
      ]);
      dialog.current?.close();
    },
  });

  const reload = useMutation({
    mutationFn: reloadExpense,
    onSuccess: (latest) => {
      conflictDialog.current?.close();
      setTarget(latest);
      setInitialDate(getInitialDate(latest));
      setAmount(String(latest.expense.amount_cents / 100));
      setCategoryId(String(latest.expense.category_id ?? ""));
      setShares(initialShares(latest.expense, users));
      setPercentages(initialPercentages(latest.expense, users));
      save.reset();
    },
  });
  const hasConflict = save.error instanceof ApiError && save.error.status === 409;

  useEffect(() => {
    if (titleInput.current) titleInput.current.autofocus = true;
    if (!dialog.current?.open) dialog.current?.showModal();
    else titleInput.current?.focus();
  }, [expense?.version]);

  useEffect(() => {
    if (hasConflict) conflictDialog.current?.showModal();
    else if (save.error) saveError.current?.focus();
  }, [hasConflict, save.error]);

  function changeAmount(value: string) {
    if (value === "") {
      setAmount("");
      setShares(["", ""]);
      return;
    }
    const total = toCents(value);
    if (!Number.isSafeInteger(total) || total < 0) return;
    setAmount(value);
    const firstPercent = percentages[0] === "" ? 50 : Number(percentages[0]);
    if (percentages[0] === "") setPercentages(["50", "50"]);
    setShares(sharesFromPercent(total, firstPercent));
  }

  function changeShare(value: string, index: 0 | 1) {
    if (value === "") {
      setShares(["", ""]);
      setPercentages(["", ""]);
      return;
    }
    const entered = toCents(value);
    const total = toCents(amount);
    if (!Number.isSafeInteger(entered) || entered < 0 || entered > total) return;
    const remainder = String((total - entered) / 100);
    setShares(index === 0 ? [value, remainder] : [remainder, value]);
    if (total > 0) setPercentages(percentagesFromShares(total, index === 0 ? entered : total - entered));
  }

  function changePercent(value: string, index: 0 | 1) {
    if (value === "") {
      setPercentages(["", ""]);
      setShares(["", ""]);
      return;
    }
    const entered = Number(value);
    if (!Number.isFinite(entered) || entered < 0 || entered > 100) return;
    const complement = String(roundPercent(100 - entered));
    setPercentages(index === 0 ? [value, complement] : [complement, value]);
    if (amount !== "") setShares(sharesFromPercent(toCents(amount), entered, index));
  }

  function applyPreset(first: number, second: number) {
    setPercentages([String(first), String(second)]);
    if (amount !== "") setShares(sharesFromPercent(toCents(amount), first));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending || categoriesUnavailable || hasConflict) return;

    const data = new FormData(event.currentTarget);
    save.mutate({
      date: String(data.get("date")),
      repeatMonthly: data.has("repeat_monthly"),
      details: {
        title: String(data.get("title")),
        category_id: categoryId === "" ? null : Number(categoryId),
        paid_by: Number(data.get("payer")),
        amount_cents: toCents(amount),
        shares: [
          { user_id: users[0].id, amount_cents: toCents(shares[0]) },
          { user_id: users[1].id, amount_cents: toCents(shares[1]) },
        ],
      },
    });
  }

  const editor = (
    <dialog
      ref={dialog}
      className="expense-modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (save.isPending) event.preventDefault();
      }}
      onClose={onClose}
    >
      <form key={expense?.version} className="expense-modal-form" method="post" onSubmit={handleSubmit}>
        <header className="expense-modal-header">
          <span className="expense-modal-icon" aria-hidden="true">
            <ReceiptText size={22} />
          </span>
          <h2 id={titleId} className="page-title min-w-0">{title}</h2>
          <Button
            variant="ghost"
            size="icon"
            className="expense-modal-close"
            aria-label="Zamknij"
            disabled={save.isPending}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </Button>
        </header>
        {save.isError && (
          <div className="stack stack-compact">
            <p ref={saveError} tabIndex={-1} className="status-message status-error" role="alert">
              {save.error.message}
            </p>
            {hasConflict && (
              <Button variant="secondary" aria-haspopup="dialog" onClick={() => conflictDialog.current?.showModal()}>
                Pokaż konflikt zapisu
              </Button>
            )}
          </div>
        )}
        <fieldset disabled={save.isPending} className="expense-modal-body">
          <legend className="sr-only">Dane wydatku</legend>
          <label className="expense-modal-field">
            Tytuł
            <input
              ref={titleInput}
              name="title"
              defaultValue={expense?.title ?? ""}
              placeholder={isCreating ? "Np. zakupy spożywcze" : undefined}
              maxLength={MAX_TITLE_LENGTH}
              required
            />
          </label>
          <label className="expense-modal-field">
            Kategoria
            <Select
              name="category_id"
              value={categoryId}
              onChange={(event) => setCategoryId(event.currentTarget.value)}
              required={isCreating}
              disabled={categoriesUnavailable}
            >
              {isCreating && <option value="" disabled>Wybierz kategorię</option>}
              {expense?.category_id === null && <option value="">Bez kategorii</option>}
              {categories.data?.map(category => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </Select>
          </label>
          {categories.isPending && <p className="status-message" role="status">Ładowanie kategorii...</p>}
          {(categories.isError || (categories.isSuccess && categories.data.length === 0)) && (
            <div className="stack">
              <p className="status-message status-error" role="alert">
                {categories.error?.message ?? "Brak dostępnych kategorii."}
              </p>
              <Button variant="secondary" disabled={categories.isFetching} onClick={() => { void categories.refetch(); }}>
                Spróbuj ponownie
              </Button>
            </div>
          )}
          <div className="expense-modal-columns">
            <label className="expense-modal-field min-w-0">
              {isRecurring ? "Kto płaci?" : "Kto płacił?"}
              <Select name="payer" defaultValue={expense?.paid_by ?? users[0].id}>
                {users.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
              </Select>
            </label>
            <label className="expense-modal-field min-w-0">
              Kwota (zł)
              <input
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                placeholder={isCreating ? "0.00" : undefined}
                value={amount}
                required
                onChange={(event) => changeAmount(event.currentTarget.value)}
              />
            </label>
          </div>
          <div className={isCreating ? "expense-modal-columns items-end" : undefined}>
            <label className="expense-modal-field min-w-0">
              {isRecurring ? "Następna data" : "Data"}
              <input name="date" type="date" defaultValue={initialDate} required={!isRecurring || initialDate !== ""} />
            </label>
            {isCreating && (
              <label className="expense-modal-checkbox">
                <input name="repeat_monthly" type="checkbox" />
                Powtarzaj
              </label>
            )}
          </div>
          <ExpenseSplit
            users={users}
            amountCents={amount === "" ? 0 : toCents(amount)}
            shares={shares}
            percentages={percentages}
            onShareChange={changeShare}
            onPercentChange={changePercent}
            onPresetSelect={applyPreset}
          />
          <div className="expense-modal-actions">
            <Button variant="secondary" onClick={() => dialog.current?.close()}>Anuluj</Button>
            <Button type="submit" disabled={save.isPending || categoriesUnavailable || hasConflict}>
              {save.isPending
                ? (isCreating ? "Dodawanie..." : "Zapisywanie...")
                : (isCreating ? "Dodaj wydatek" : "Zapisz zmiany")}
            </Button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );

  return (
    <>
      {editor}
      <dialog
        ref={conflictDialog}
        className="expense-modal"
        aria-labelledby={conflictTitleId}
        aria-describedby={conflictDescriptionId}
        onCancel={(event) => {
          if (reload.isPending) event.preventDefault();
        }}
      >
        <div className="expense-modal-body">
          <h2 id={conflictTitleId} className="page-title">Konflikt zapisu</h2>
          <p id={conflictDescriptionId}>
            {save.error?.message} Wczytanie aktualnych danych zastąpi wartości w formularzu.
          </p>
          {reload.isError && <p className="status-message status-error" role="alert">{reload.error.message}</p>}
          <div className="expense-modal-actions">
            <Button variant="secondary" disabled={reload.isPending} onClick={() => conflictDialog.current?.close()}>
              Wróć do formularza
            </Button>
            <Button disabled={reload.isPending} onClick={() => {
              if (target.mode !== "create") reload.mutate(target);
            }}>
              {reload.isPending ? "Wczytywanie..." : "Wczytaj aktualne dane"}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
