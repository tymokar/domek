import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RecurringExpense, User } from "@/shared/types";
import { lazy, Suspense, useState } from "react";
import { toast } from "react-hot-toast";
import { RecurringExpenseCard } from "../features/expenses/RecurringExpenseCard";
import { deleteRecurringExpense, getRecurringExpenses, setRecurringExpenseActive } from "../features/expenses/recurring-api";

const ExpenseDialog = lazy(() =>
  import("../features/expenses/ExpenseDialog").then((m) => ({ default: m.ExpenseDialog })),
);

export function RecurringExpensesPage(props: { users: [User, User] }) {
  const queryClient = useQueryClient();
  const cycles = useQuery({ queryKey: ["recurring-expenses"], queryFn: getRecurringExpenses, staleTime: 30_000 });
  const [cycleToEdit, setCycleToEdit] = useState<RecurringExpense | null>(null);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["recurring-expenses"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  }

  async function onError(error: Error) {
    toast.error(error.message);
    await refresh();
  }

  const toggle = useMutation({
    mutationFn: setRecurringExpenseActive,
    onSuccess: async () => {
      toast.success("Zmieniono stan cyklu.");
      await refresh();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: deleteRecurringExpense,
    onSuccess: async () => {
      toast.success("Usunięto cykl. Istniejące wydatki zostały zachowane.");
      await refresh();
    },
    onError,
  });
  const busy = toggle.isPending || remove.isPending;

  return (
    <section className="stack stack-compact recurring-page" aria-label="Wydatki cykliczne">
      <h1 className="page-title">Wydatki cykliczne</h1>
      {cycleToEdit && (
        <Suspense fallback={null}>
          <ExpenseDialog
            target={{ mode: "edit-recurring", expense: cycleToEdit }}
            users={props.users}
            onClose={() => setCycleToEdit(null)}
          />
        </Suspense>
      )}
      {cycles.isPending && <p className="status-message" role="status">Ładowanie cykli...</p>}
      {cycles.error && <p className="status-message status-error" role="alert">{cycles.error.message}</p>}
      {cycles.data?.length === 0 && <p className="status-message">Brak wydatków cyklicznych.</p>}
      {cycles.data?.map(cycle => (
        <RecurringExpenseCard
          key={cycle.id}
          cycle={cycle}
          users={props.users}
          isPending={busy}
          onEdit={() => setCycleToEdit(cycle)}
          onToggle={() => toggle.mutate({ id: cycle.id, active: !cycle.active })}
          onRemove={() => remove.mutate(cycle.id)}
        />
      ))}
    </section>
  );
}
