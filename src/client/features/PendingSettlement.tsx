import type { Settlement, User } from "@/shared/types";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { currency } from "../lib/currency";
import { useMutation } from "@tanstack/react-query";
import { cancelSettlement, confirmSettlement } from "./settlements";

export function PendingSettlement(props: {
  settlement: Settlement;
  currentUser: User;
  otherUser: User;
  onSuccess: () => Promise<void>;
}) {
  const confirmation = useMutation({
    mutationFn: () =>
      confirmSettlement(props.settlement.id, {
        confirmed_by: props.currentUser.id,
      }),
    onSuccess: props.onSuccess,
  });

  const cancellation = useMutation({
    mutationFn: () =>
      cancelSettlement(props.settlement.id, {
        cancelled_by: props.currentUser.id,
      }),
    onSuccess: props.onSuccess,
  });

  const isBusy = confirmation.isPending || cancellation.isPending;
  const mutationError = cancellation.error ?? confirmation.error;

  const isRequester = props.settlement.requested_by === props.currentUser.id;

  return (
    <section className="stack">
      <h1 className="page-title">Rozliczenie</h1>
      <Card className="pending-settlement stack">
        <div className="stack stack-compact">
          <h2 className="pending-settlement-title">
            <span>
              {isRequester ? "Czekamy na potwierdzenie" : "Potwierdź otrzymanie przelewu"}
            </span>
          </h2>
        </div>

        <div className="pending-settlement-summary">
          <span className="pending-settlement-description">Kwota rozliczenia</span>
          <p className="pending-settlement-amount">
            {currency.format(props.settlement.amount_cents / 100)}
          </p>
          <p className="pending-settlement-description">
            {isRequester ? `Do: ${props.otherUser.name}` : `Od: ${props.otherUser.name}`}
          </p>
        </div>

        <div className="pending-settlement-actions">
          {!isRequester && (
            <Button className="pending-settlement-confirm" disabled={isBusy} onClick={() => confirmation.mutate()}>
              {confirmation.isPending ? "Potwierdzanie..." : "Potwierdzam otrzymanie"}
            </Button>
          )}
          <Button
            variant="secondary"
            className="pending-settlement-cancel"
            disabled={isBusy}
            onClick={() => cancellation.mutate()}
          >
            {cancellation.isPending
              ? isRequester ? "Anulowanie..." : "Odrzucanie..."
              : isRequester ? "Anuluj rozliczenie" : "Odrzuć rozliczenie"}
          </Button>
        </div>
        {mutationError && (
          <p className="status-message status-error" role="alert">
            {mutationError.message}
          </p>
        )}
      </Card>
    </section>
  );
}
