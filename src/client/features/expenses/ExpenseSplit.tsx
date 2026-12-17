import type { User } from "@/shared/types";

export function ExpenseSplit(props: {
  users: [User, User];
  shares: [string, string];
  onSplitChange: (value: string, index: number) => void;
}) {
  return (
    <fieldset className="expense-split">
      <legend className="sr-only">Podział wydatku</legend>
      {props.users.map((user, index) => (
        <label key={user.id} className="expense-modal-field min-w-0">
          <span className="expense-split-name">{user.name} <span className="expense-modal-description">(zł)</span></span>
          <input
            name={`amount-user-${user.id}`}
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={props.shares[index]}
            onChange={(event) => props.onSplitChange(event.currentTarget.value, index)}
            required
          />
        </label>
      ))}
    </fieldset>
  );
}
