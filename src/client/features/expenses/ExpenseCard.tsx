import { memo } from "react";
import { Trash2 } from "lucide-react";
import type { ExpenseWithShares } from "@/shared/types";
import { Button } from "@/client/components/Button";
import { Card } from "@/client/components/Card";
import { useConfirm } from "@/client/components/ConfirmDialog";
import { currency } from "@/client/lib/currency";
import { CategoryIcon } from "../CategoryIcon";

const monthFormatter = new Intl.DateTimeFormat("pl-PL", {
  month: "short",
  timeZone: "UTC",
});

const monthNames: Record<string, string> = Object.fromEntries(
  Array.from({ length: 12 }, (_, index) => {
    const key = String(index + 1).padStart(2, "0");
    return [key, monthFormatter.format(new Date(Date.UTC(2026, index, 1)))];
  }),
);

export const ExpenseCard = memo(function ExpenseCard(props: {
  expense: ExpenseWithShares;
  currentUserId: number;
  onEdit?: (expense: ExpenseWithShares) => void;
  onRemove?: (id: number) => void;
  isPending?: boolean;
}) {
  const { onEdit, onRemove } = props;
  const confirm = useConfirm();
  const [year, monthKey, day] = props.expense.date.split("-");
  const month = (monthKey && monthNames[monthKey]) ?? monthKey ?? "";

  const share = props.expense.shares.find(
    (s) => s.user_id === props.currentUserId,
  );

  let msg = "Brak danych o podziale";
  let settlementAmount: string | undefined;
  let balanceStatus = "settled";

  if (share) {
    const paid =
      props.expense.paid_by === props.currentUserId
        ? props.expense.amount_cents
        : 0;
    const difference = paid - share.amount_cents;
    settlementAmount = currency.format(Math.abs(difference) / 100);
    if (difference > 0) {
      msg = "Pożyczyłeś/aś";
      balanceStatus = "positive";
    } else if (difference < 0) {
      msg = "Pożyczono Ci";
      balanceStatus = "negative";
    } else msg = "Nie dotyczy";
  }

  return (
    <Card className="expense-card" data-read-only={!onRemove}>
      {onEdit && (
        <button
          type="button"
          className="expense-edit"
          aria-label={`Edytuj wydatek: ${props.expense.title}`}
          aria-haspopup="dialog"
          disabled={props.isPending}
          onClick={() => onEdit(props.expense)}
        />
      )}
      <time dateTime={props.expense.date} className="expense-date">
        <span className="expense-day">{day}</span>
        <span>{month}</span>
        <span>{year}</span>
      </time>

      <CategoryIcon categoryId={props.expense.category_id} categoryName={props.expense.category_name} />

      <div className="expense-details min-w-0">
        <div className="expense-heading">
          <p className="expense-title" title={props.expense.title}>{props.expense.title}</p>
          <span className="expense-category" title={props.expense.category_name ?? "Bez kategorii"}>
            <span aria-hidden="true">·</span>
            <span className="expense-category-name">{props.expense.category_name ?? "Bez kategorii"}</span>
          </span>
        </div>
        <p className="expense-payment">
          {props.expense.paid_by_name} zapłacił/a{" "}
          <span className="tabular-nums">
            {currency.format(props.expense.amount_cents / 100)}
          </span>
        </p>
      </div>
      <p className="expense-settlement" data-balance={balanceStatus}>
        <span className="expense-settlement-label">{msg}</span>
        {settlementAmount !== undefined && (
          <span className="expense-settlement-amount">{settlementAmount}</span>
        )}
      </p>
      {onRemove && (
        <Button
          variant="ghost"
          size="icon"
          className="expense-delete"
          aria-label={`Usuń wydatek: ${props.expense.title}`}
          title="Usuń wydatek"
          aria-haspopup="dialog"
          disabled={props.isPending}
          onClick={() =>
            confirm({
              title: "Usunąć wydatek?",
              description: `Wydatek „${props.expense.title}” zostanie usunięty.`,
              confirmLabel: "Usuń wydatek",
              onConfirm: () => onRemove(props.expense.id),
            })
          }
        >
          <Trash2 size={20} aria-hidden="true" />
        </Button>
      )}
    </Card>
  );
});
