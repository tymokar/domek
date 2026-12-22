import type { User } from "@/shared/types";

const PRESETS: readonly [number, number][] = [
  [100, 0],
  [70, 30],
  [50, 50],
  [30, 70],
  [0, 100],
];

export function ExpenseSplit({
  users,
  amountCents,
  shares,
  percentages,
  onShareChange,
  onPercentChange,
  onPresetSelect,
}: {
  users: [User, User];
  amountCents: number;
  shares: [string, string];
  percentages: [string, string];
  onShareChange: (value: string, index: 0 | 1) => void;
  onPercentChange: (value: string, index: 0 | 1) => void;
  onPresetSelect: (first: number, second: number) => void;
}) {
  const hasAmount = Number.isSafeInteger(amountCents) && amountCents > 0;

  function isPresetActive(first: number, second: number) {
    if (!hasAmount) {
      return percentages[0] !== "" && Number(percentages[0]) === first && Number(percentages[1]) === second;
    }
    if (shares[0] === "" || shares[1] === "") return false;
    const expectedFirst = Math.round((amountCents * first) / 100);
    return Math.round(Number(shares[0]) * 100) === expectedFirst &&
      Math.round(Number(shares[1]) * 100) === amountCents - expectedFirst;
  }

  return (
    <fieldset className="stack stack-compact min-w-0">
      <legend className="sr-only">Podział wydatku</legend>
      <div className="expense-split-header">
        <span className="text-sm font-medium" aria-hidden="true">Podział</span>
        <div className="stats-range-options expense-split-presets" role="group" aria-label="Popularne podziały">
          {PRESETS.map(([first, second]) => (
            <button
              key={`${first}-${second}`}
              type="button"
              className="expense-split-preset"
              aria-pressed={isPresetActive(first, second)}
              onClick={() => onPresetSelect(first, second)}
            >
              {first}/{second}
            </button>
          ))}
        </div>
      </div>

      <div className="expense-split">
        {users.map((user, rawIndex) => {
          const index = rawIndex as 0 | 1;
          return (
            <div key={user.id} className="expense-modal-field min-w-0">
              <span className="expense-split-name" aria-hidden="true">{user.name}</span>
              <div className="expense-split-dual">
                <label className="expense-split-dual-amount">
                  <span className="sr-only">{user.name} (zł)</span>
                  <input
                    name={`amount-user-${user.id}`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={shares[index]}
                    onChange={(event) => onShareChange(event.currentTarget.value, index)}
                    required
                  />
                  <span className="expense-split-unit" aria-hidden="true">zł</span>
                </label>
                <label className="expense-split-dual-percent">
                  <span className="sr-only">{user.name} (%)</span>
                  <input
                    name={`percent-user-${user.id}`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="50"
                    value={percentages[index]}
                    onChange={(event) => onPercentChange(event.currentTarget.value, index)}
                  />
                  <span className="expense-split-unit" aria-hidden="true">%</span>
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
