import { useQuery } from "@tanstack/react-query";
import { getSettlementExpenses } from "./settlements";
import { Button } from "../components/Button";
import { ExpenseCard } from "./expenses/ExpenseCard";

export function SettlementExpenses(props: {
  settlementId: number;
  currentUserId: number;
}) {
  const expensesQuery = useQuery({
    queryKey: ["settlement-expenses", props.settlementId],
    queryFn: () => getSettlementExpenses(props.settlementId),
    staleTime: Infinity,
  });

  if (expensesQuery.isPending) {
    return <p className="status-message" role="status">Ładowanie wydatków...</p>;
  }

  if (expensesQuery.data === undefined) {
    return (
      <div className="stack">
        <p className="status-message status-error" role="alert">
          {expensesQuery.error?.message ?? "Nie można pobrać wydatków"}
        </p>
        <Button variant="secondary" size="sm" onClick={() => {
          void expensesQuery.refetch();
        }}>
          Spróbuj ponownie
        </Button>
      </div>
    );
  }

  return (
    <div>
      {expensesQuery.error && (
        <p className="status-message status-error" role="alert">
          Nie udało się odświeżyć wydatków rozliczenia. Wyświetlane informacje mogą
          być nieaktualne.
        </p>
      )}
      {expensesQuery.data.length === 0 && <p className="status-message">Brak wydatków w tym rozliczeniu.</p>}
      <ul className="settlement-expenses stack stack-compact" aria-label="Wydatki w rozliczeniu">
        {expensesQuery.data.map(expense => (
          <li key={expense.id}>
            <ExpenseCard
              expense={expense}
              currentUserId={props.currentUserId}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
