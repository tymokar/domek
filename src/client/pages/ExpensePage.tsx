import { Button } from "@/client/components/Button";
import { BalanceSummary } from "@/client/features/BalanceSummary";
import { deleteExpense } from "@/client/features/expenses/api";
import { ExpenseCard } from "@/client/features/expenses/ExpenseCard";
import type { ExpenseDialogTarget } from "@/client/features/expenses/ExpenseDialog";
import type { Dashboard, ExpenseWithShares, User } from "@/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { lazy, Suspense, useCallback, useState } from "react";
import { useOutletContext } from "react-router";
import { toast } from "react-hot-toast";
import { createSettlement } from "../features/settlements";

const ExpenseDialog = lazy(() =>
  import("@/client/features/expenses/ExpenseDialog").then((m) => ({ default: m.ExpenseDialog })),
);

export function ExpensePage(props: { currentUser: User; otherUser: User }) {
  const queryClient = useQueryClient();
  const { data: { expenses, balances }, error } = useOutletContext<{ data: Dashboard; error: Error | null }>();
  const [expenseDialog, setExpenseDialog] = useState<ExpenseDialogTarget | null>(null);
  const userBalance = balances.find((entry) => entry.id === props.currentUser.id);

  async function reloadQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      queryClient.invalidateQueries({ queryKey: ["pending-settlement"] }),
      queryClient.invalidateQueries({ queryKey: ["settlements"] }),
      queryClient.invalidateQueries({ queryKey: ["settlement-expenses"] }),
    ]);
  }

  const removeExpense = useMutation({
    mutationFn: deleteExpense,
    onSuccess: async () => {
      toast.success("Usunięto wydatek.");
      await reloadQueries();
    },
    onError: async (error) => {
      toast.error(error.message);
      await reloadQueries();
    },
  });

  const requestSettlement = useMutation({
    mutationFn: createSettlement,
    onSuccess: async () => {
      toast.success("Wysłano rozliczenie do potwierdzenia.");
      await reloadQueries();
    },
    onError: async (error) => {
      toast.error(error.message);
      await reloadQueries();
    },
  });

  function handleSettle() {
    if (requestSettlement.isPending) return;
    if (!userBalance || userBalance.balance_cents >= 0) return;
    requestSettlement.mutate({
      requested_by: props.currentUser.id,
      expected_amount_cents: Math.abs(userBalance.balance_cents),
    });
  }

  const handleEdit = useCallback((expense: ExpenseWithShares) => {
    setExpenseDialog({ mode: "edit", expense });
  }, []);

  const handleRemove = useCallback((id: number) => {
    if (removeExpense.isPending) return;
    removeExpense.mutate(id);
  }, [removeExpense]);

  if (!userBalance) {
    return (
      <p className="status-message status-error" role="alert">
        Nie znaleziono balansu użytkownika
      </p>
    );
  }

  return (
    <section className="expenses-page stack">
      <Button
        className="add-expense-button"
        aria-haspopup="dialog"
        onClick={() => setExpenseDialog({ mode: "create" })}
      >
        <Plus size={20} aria-hidden="true" />
        Dodaj wydatek
      </Button>
      {expenseDialog && (
        <Suspense fallback={null}>
          <ExpenseDialog
            target={expenseDialog}
            users={[props.currentUser, props.otherUser]}
            onClose={() => setExpenseDialog(null)}
          />
        </Suspense>
      )}
      {error && (
        <p className="status-message status-error shrink-0" role="alert">
          Nie udało się odświeżyć danych. Wyświetlane informacje mogą być nieaktualne.
        </p>
      )}
      <h1 className="page-title shrink-0">Cześć, {props.currentUser.name}!</h1>
      <BalanceSummary
        userBalance={userBalance}
        otherUser={props.otherUser}
        onSettle={handleSettle}
        isPending={requestSettlement.isPending}
      />
      <h2 className="page-title shrink-0">Ostatnie wydatki</h2>
      <div className="expense-list">
        <div className="expense-list-content stack stack-compact">
          {expenses.length === 0 ? (
            <p className="status-message">Brak wydatków</p>
          ) : (
            expenses.map((expense) => (
              <ExpenseCard
                key={expense.id}
                expense={expense}
                currentUserId={props.currentUser.id}
                onEdit={handleEdit}
                onRemove={handleRemove}
                isPending={removeExpense.isPending}
              />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
