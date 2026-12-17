import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ExpenseStatsPeriods } from "@/shared/types";
import { Button } from "@/client/components/Button";
import { Select } from "@/client/components/Select";

const monthFormat = new Intl.DateTimeFormat("pl-PL", { month: "long", year: "numeric", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("pl-PL", { dateStyle: "short", timeZone: "UTC" });

export function MonthPicker({ month, months, onChange }: {
  month: string;
  months: string[];
  onChange: (month: string) => void;
}) {
  const availableMonths = months.includes(month) ? months : [...months, month].sort().reverse();
  const monthIndex = availableMonths.indexOf(month);
  const previousMonth = availableMonths[monthIndex + 1];
  const nextMonth = availableMonths[monthIndex - 1];

  return (
    <fieldset>
      <legend className="sr-only">Wybrany miesiąc</legend>
      <div className="stats-month-picker">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Poprzedni miesiąc"
          aria-disabled={!previousMonth}
          onClick={() => {
            if (previousMonth) onChange(previousMonth);
          }}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </Button>
        <output>{monthFormat.format(new Date(`${month}-01T00:00:00Z`))}</output>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Następny miesiąc"
          aria-disabled={!nextMonth}
          onClick={() => {
            if (nextMonth) onChange(nextMonth);
          }}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </Button>
      </div>
    </fieldset>
  );
}

export function SettlementPicker({ settlement, settlements, isUnavailable, onChange }: {
  settlement: number | "current";
  settlements: ExpenseStatsPeriods["settlements"];
  isUnavailable: boolean;
  onChange: (settlement: number | "current") => void;
}) {
  const availableSettlements = isUnavailable ? settlements.filter(({ id }) => id !== settlement) : settlements;
  const isMissing = typeof settlement === "number" &&
    (isUnavailable || !settlements.some(({ id }) => id === settlement));

  return (
    <label>
      <span className="sr-only">Okres rozliczeniowy</span>
      <Select
        value={settlement}
        onChange={(event) => {
          const value = event.currentTarget.value;
          onChange(value === "current" ? value : Number(value));
        }}
      >
        {isMissing && <option value={settlement} disabled>Rozliczenie niedostępne</option>}
        <option value="current">Bieżący okres</option>
        {availableSettlements.map((period) => {
          const first = new Date(`${period.first_expense_date}T00:00:00Z`);
          const last = new Date(`${period.last_expense_date}T00:00:00Z`);
          return (
            <option key={period.id} value={period.id}>
              {dateFormat.formatRange(first, last)}
            </option>
          );
        })}
      </Select>
    </label>
  );
}
