import { Trash2 } from "lucide-react";
import type { RecurringExpense, User } from "@/shared/types";
import { Button } from "@/client/components/Button";
import { Card } from "@/client/components/Card";
import { useConfirm } from "@/client/components/ConfirmDialog";
import { currency } from "@/client/lib/currency";
import { CategoryIcon } from "../CategoryIcon";

function formatDate(date: string): string {
  return date.split("-").reverse().join(".");
}

export function RecurringExpenseCard(props: {
  cycle: RecurringExpense;
  users: User[];
  isPending: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { cycle } = props;
  const confirm = useConfirm();
  const toggleLabel = cycle.active ? "Wyłącz cykl" : "Włącz cykl";

  return (
    <Card className="expense-card recurring-expense-card">
      <button
        type="button"
        className="expense-edit"
        aria-label={`Edytuj wydatek cykliczny: ${cycle.title}`}
        aria-haspopup="dialog"
        disabled={props.isPending}
        onClick={props.onEdit}
      />
      <CategoryIcon categoryId={cycle.category_id} categoryName={cycle.category_name} />
      <div className="expense-details min-w-0">
        <div className="expense-heading">
          <h2 className="expense-title" title={cycle.title}>{cycle.title}</h2>
          <span className="expense-category" title={cycle.category_name ?? "Bez kategorii"}>
            <span aria-hidden="true">·</span>
            <span className="expense-category-name">{cycle.category_name ?? "Bez kategorii"}</span>
          </span>
        </div>
        <p className="expense-payment">
          {cycle.paid_by_name} płaci{" "}
          <span className="tabular-nums">{currency.format(cycle.amount_cents / 100)}</span>
        </p>
        <p className="recurring-next-date">
          Następny: {cycle.active && cycle.next_date ? <time dateTime={cycle.next_date}>{formatDate(cycle.next_date)}</time> : null}
        </p>
      </div>
      <div className="recurring-expense-actions">
        <Button
          variant="secondary"
          size="sm"
          className="recurring-toggle"
          data-active={cycle.active}
          aria-pressed={cycle.active}
          disabled={props.isPending}
          onClick={props.onToggle}
          aria-label={`${toggleLabel}: ${cycle.title}`}
          title={toggleLabel}
        >
          {cycle.active ? "Włączony" : "Wyłączony"}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          disabled={props.isPending}
          aria-label={`Usuń cykl: ${cycle.title}`}
          title="Usuń cykl"
          className="recurring-remove"
          aria-haspopup="dialog"
          onClick={() =>
            confirm({
              title: "Usunąć cykl?",
              description: `Cykl „${cycle.title}” zostanie usunięty. Istniejące wydatki pozostaną, a oczekujące wystąpienia zostaną usunięte.`,
              confirmLabel: "Usuń cykl",
              onConfirm: props.onRemove,
            })
          }
        >
          <Trash2 size={18} aria-hidden="true" />
        </Button>
      </div>
      <div className="expense-settlement">
        <div className="recurring-shares" aria-label="Podział kwoty">
          {cycle.shares.map(share => (
            <span key={share.user_id} className="recurring-share">
              <span className="recurring-share-name">
                {props.users.find(user => user.id === share.user_id)?.name ?? "Użytkownik"}
              </span>
              <span className="recurring-share-amount">{currency.format(share.amount_cents / 100)}</span>
            </span>
          ))}
        </div>
        {cycle.pending_count > 0 && (
          <p className="recurring-pending" role="status">
            Oczekujące: {cycle.pending_count} · Zostaną dodane po zakończeniu rozliczenia.
          </p>
        )}
      </div>
    </Card>
  );
}
