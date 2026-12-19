import { memo } from "react";
import { ChevronDown, ReceiptText, Trash2 } from "lucide-react";
import type { SettlementSummary } from "@/shared/types";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { useConfirm } from "../components/ConfirmDialog";
import { currency } from "@/client/lib/currency";
import { SettlementExpenses } from "./SettlementExpenses";
import { settlementTitle } from "./settlements";

export const SettlementCard = memo(function SettlementCard(props: {
  settlement: SettlementSummary;
  currentUserId: number;
  expanded: boolean;
  onRemove: (id: number) => void;
  isPending: boolean;
  onToggle: (id: number) => void;
}) {
  const { settlement, expanded, onToggle } = props;
  const title = settlementTitle(settlement);
  const confirm = useConfirm();
  return (
    <Card className="expense-card settlement-card">
      <ReceiptText aria-hidden="true" className="expense-icon" />

      <div className="expense-details min-w-0">
        <h2 className="expense-title">{title}</h2>
        <p className="expense-payment">
          Liczba wydatków: {settlement.expense_count}
        </p>
      </div>

      <p className="expense-settlement">
        <span className="expense-settlement-label">
          {settlement.requested_by_name} rozliczył/a
        </span>
        <span className="expense-settlement-amount">
          {currency.format(settlement.amount_cents / 100)}
        </span>
      </p>
      <div className="settlement-actions">
        <Button
          variant="ghost"
          size="icon"
          className="settlement-toggle"
          aria-label={`Usuń rozliczenie: ${title}`}
          title="Usuń rozliczenie"
          aria-haspopup="dialog"
          disabled={props.isPending}
          onClick={() =>
            confirm({
              title: "Usunąć rozliczenie?",
              description: `Rozliczenie ${title} oraz wszystkie zawarte w nim wydatki zostaną usunięte. Tej operacji nie da się cofnąć.`,
              confirmLabel: "Usuń rozliczenie",
              onConfirm: () => props.onRemove(settlement.id),
            })
          }
        >
          <Trash2 size={20} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="settlement-toggle"
          onClick={() => onToggle(settlement.id)}
          aria-expanded={expanded}
          aria-controls={`settlement-details-${settlement.id}`}
          aria-label={`${expanded ? "Ukryj" : "Pokaż"} szczegóły rozliczenia: ${title}`}
        >
          <ChevronDown
            size={20}
            aria-hidden="true"
            className={expanded ? "rotate-180" : ""}
          />
        </Button>
      </div>
      <div
        id={`settlement-details-${settlement.id}`}
        hidden={!expanded}
        className="settlement-details"
      >
        {expanded && (
          <SettlementExpenses
            settlementId={settlement.id}
            currentUserId={props.currentUserId}
          />
        )}
      </div>
    </Card>
  );
});
