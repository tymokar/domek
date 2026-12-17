import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteSettlement, getSettlements } from "../features/settlements";
import { SettlementCard } from "../features/SettlementCard";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Link } from "react-router";

export function HistoryPage(props: { currentUserId: number }) {
  const [expandedIds, setExpandedIds] = useState<number[]>([]);
  const queryClient = useQueryClient();

  function toggleSettlement(id: number) {
    setExpandedIds((current) =>
      current.includes(id)
        ? current.filter((expandedId) => expandedId !== id)
        : [...current, id],
    );
  }

  const removeSettlement = useMutation({
    mutationFn: deleteSettlement,
    onSuccess: async () => {
      toast.success("Usunięto rozliczenie.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["settlements"] }),
        queryClient.invalidateQueries({ queryKey: ["settlement-expenses"] }),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });

  function handleRemove(id: number) {
    if (removeSettlement.isPending) return;
    removeSettlement.mutate(id);
  }

  const settlementsQuery = useQuery({
    queryKey: ["settlements"],
    queryFn: getSettlements,
    staleTime: 30_000,
  });
  if (settlementsQuery.isPending) {
    return <p className="status-message">Ładowanie historii rozliczeń</p>;
  }

  if (settlementsQuery.data === undefined) {
    return (
      <p className="status-message status-error" role="alert">
        {settlementsQuery.error?.message ??
          "Nie można pobrać historii rozliczeń"}
      </p>
    );
  }

  return (
    <section className="stack">
      <header className="nested-page-header">
        <Link className="button button-ghost back-link" to="/wiecej" aria-label="Wróć do sekcji Więcej">
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <h1 className="page-title">Historia rozliczeń</h1>
      </header>
      {settlementsQuery.error && (
        <p className="status-message status-error" role="alert">
          Nie udało się odświeżyć historii. Wyświetlane informacje mogą być
          nieaktualne.
        </p>
      )}
      {settlementsQuery.data.length === 0 && (
        <p className="status-message">Brak przeszłych rozliczeń</p>
      )}
      <div className="stack stack-compact">
        {settlementsQuery.data.map((s) => (
          <SettlementCard
            key={s.id}
            settlement={s}
            currentUserId={props.currentUserId}
            expanded={expandedIds.includes(s.id)}
            onRemove={handleRemove}
            isPending={removeSettlement.isPending}
            onToggle={() => toggleSettlement(s.id)}
          />
        ))}
      </div>
    </section>
  );
}
