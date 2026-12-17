import { Card } from "@/client/components/Card";
import { Button } from "@/client/components/Button";
import type { User, UserBalance } from "@/shared/types";
import { currency } from "@/client/lib/currency";

export function BalanceSummary(props: {
  userBalance: UserBalance;
  otherUser: User;
  onSettle: () => void;
  isPending: boolean;
}) {
  const userBalance = props.userBalance;

  const currentBalance = userBalance.balance_cents / 100;
  const amountDue = currency.format(Math.abs(currentBalance));
  let balanceStatus = "settled";
  let balanceMessage = "Jesteście rozliczeni 😊";

  if (currentBalance < 0) {
    balanceStatus = "negative";
    balanceMessage = `Jesteś winny/a ${props.otherUser.name}: `;
  } else if (currentBalance > 0) {
    balanceStatus = "positive";
    balanceMessage = `${props.otherUser.name} jest Ci winny/a `;
  }

  return (
    <Card
      className="balance-card flex shrink-0 items-center"
      data-balance={balanceStatus}
    >
      <p className="balance-description min-w-0 flex-1">
        {balanceMessage}
        {currentBalance !== 0 && (
          <>
            <span className="balance-amount">{amountDue}</span>.
          </>
        )}
      </p>
      {currentBalance < 0 && (
        <Button
          size="sm"
          className="shrink-0 whitespace-nowrap"
          onClick={props.onSettle}
          disabled={props.isPending}
        >
          {props.isPending ? "Tworzenie..." : "Rozlicz wydatki"}
        </Button>
      )}
    </Card>
  );
}
