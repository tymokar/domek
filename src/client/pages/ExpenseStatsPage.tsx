import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import type { ExpenseStats, ExpenseStatsFilter } from "@/shared/types";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { getCategoryAppearance } from "../features/category-appearance";
import { CategoryIcon } from "../features/CategoryIcon";
import { MonthPicker, SettlementPicker } from "../features/expenses/ExpenseStatsPeriodPickers";
import { getExpenseStats, getExpenseStatsPeriods } from "../features/expenses/stats-api";
import { ApiError } from "../lib/api";
import { currency } from "../lib/currency";

const statsQueryKey = ["expense-stats"] as const;
const percentFormat = new Intl.NumberFormat("pl-PL", { style: "percent", maximumFractionDigits: 1 });
const rangeModes = [
  { label: "Miesiąc", isSettlement: false },
  { label: "Rozliczenia", isSettlement: true },
];

function isNotFound(error: Error | null) {
  return error instanceof ApiError && error.status === 404;
}

function categoryChartColor(id: number | null, name: string | null) {
  const { color } = getCategoryAppearance(id, name);
  return `color-mix(in oklab, ${color} var(--stats-pie-color-strength), white)`;
}

function ExpenseStatsResults({ stats }: { stats: ExpenseStats }) {
  const total = currency.format(stats.total_cents / 100);
  let end = 0;
  const segments = stats.categories.map(({ id, name, amount_cents }, index) => {
    const start = (end / stats.total_cents) * 100;
    end += amount_cents;
    const stop = index === stats.categories.length - 1 ? 100 : (end / stats.total_cents) * 100;
    return `${categoryChartColor(id, name)} ${start}% ${stop}%`;
  });

  return (
    <>
      {stats.categories.length === 0 ? (
        <section className="card stack stack-compact">
          <h2 className="card-title">Łączne wydatki</h2>
          <p className="stats-total">{total}</p>
          <p className="text-muted-foreground" role="status">Brak wydatków w tym okresie.</p>
        </section>
      ) : (
        <section className="card stack">
          <h2 className="card-title" id="stats-categories-heading">Wydatki według kategorii</h2>
          <div className="stats-category-breakdown">
            <div
              className="stats-pie"
              style={{ backgroundImage: `conic-gradient(${segments.join(", ")})` }}
            >
              <p className="stats-pie-center">
                <span>Łączne wydatki</span>
                <strong className="stats-total">{total}</strong>
              </p>
            </div>
            <table className="stats-table" aria-labelledby="stats-categories-heading">
              <thead>
                <tr>
                  <th scope="col">Kategoria</th>
                  <th scope="col">Udział</th>
                  <th scope="col">Kwota</th>
                </tr>
              </thead>
              <tbody>
                {stats.categories.map((category) => (
                  <tr key={category.id ?? "uncategorized"}>
                    <th scope="row">
                      <span className="stats-category">
                        <CategoryIcon categoryId={category.id} categoryName={category.name} />
                        {category.name ?? "Bez kategorii"}
                      </span>
                    </th>
                    <td className="text-muted-foreground">
                      {percentFormat.format(category.amount_cents / stats.total_cents)}
                    </td>
                    <td className="stats-amount">{currency.format(category.amount_cents / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="card stack stack-compact">
        <h2 className="card-title" id="stats-contributions-heading">Wkład osób</h2>
        <table className="stats-table" aria-labelledby="stats-contributions-heading">
          <thead>
            <tr>
              <th scope="col">Osoba</th>
              <th scope="col">Zapłacono</th>
              <th scope="col">Udział w kosztach</th>
            </tr>
          </thead>
          <tbody>
            {stats.contributions.map((person) => (
              <tr key={person.id}>
                <th scope="row">{person.name}</th>
                <td>{currency.format(person.paid_cents / 100)}</td>
                <td>{currency.format(person.share_cents / 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function StatsLoadError({ message, retryLabel, query }: {
  message: string;
  retryLabel: string;
  query: Pick<UseQueryResult, "isFetching" | "refetch">;
}) {
  return (
    <div className="stack stack-compact">
      <p className="status-message status-error" role="alert">{message}</p>
      <Button
        variant="secondary"
        className="self-center"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {retryLabel}
      </Button>
    </div>
  );
}

function ExpenseStatsReport({ query, isUnavailable }: {
  query: UseQueryResult<ExpenseStats>;
  isUnavailable: boolean;
}) {
  if (query.isPending) {
    return <p className="status-message" role="status">Ładowanie statystyk wydatków…</p>;
  }

  if (isUnavailable) {
    return <p className="status-message status-error" role="alert">{query.error?.message}</p>;
  }

  return (
    <>
      {query.isError && (
        <StatsLoadError
          message={query.data ? "Nie udało się odświeżyć statystyk wydatków." : query.error.message}
          retryLabel="Spróbuj ponownie"
          query={query}
        />
      )}
      {query.data && <ExpenseStatsResults stats={query.data} />}
    </>
  );
}

export function ExpenseStatsPage() {
  const [filter, setFilter] = useState<ExpenseStatsFilter>();
  const periodsQuery = useQuery({
    queryKey: [...statsQueryKey, "periods"],
    queryFn: ({ signal }) => getExpenseStatsPeriods(signal),
    staleTime: 30_000,
  });
  const statsQuery = useQuery({
    queryKey: [...statsQueryKey, "report", filter],
    queryFn: ({ signal }) => getExpenseStats(filter, signal),
    staleTime: 30_000,
    retry: (failureCount, error) => !isNotFound(error) && failureCount < 3,
  });
  const periods = periodsQuery.data;
  const month = filter && "month" in filter ? filter.month : undefined;
  const settlement = filter && "settlement" in filter ? filter.settlement : undefined;
  const isUnavailable = typeof settlement === "number" && isNotFound(statsQuery.error);

  return (
    <section className="stats-report stack">
      <h1 className="page-title">Statystyki</h1>
      <Card className="stats-filters">
        <fieldset>
          <legend className="sr-only">Rodzaj zakresu</legend>
          <div className="stats-range-options">
            {rangeModes.map(({ label, isSettlement }) => (
              <label key={label}>
                <input
                  type="radio"
                  className="sr-only"
                  name="stats-range"
                  checked={isSettlement === (settlement !== undefined)}
                  onChange={() => setFilter(isSettlement ? { settlement: "current" } : undefined)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {periodsQuery.isPending && (
          <p className="status-message" role="status">Ładowanie dostępnych okresów…</p>
        )}
        {periodsQuery.isError && (
          <StatsLoadError
            message={periods ? "Nie udało się odświeżyć dostępnych okresów." : periodsQuery.error.message}
            retryLabel="Pobierz okresy ponownie"
            query={periodsQuery}
          />
        )}
        {periods && (settlement !== undefined ? (
          <SettlementPicker
            settlement={settlement}
            settlements={periods.settlements}
            isUnavailable={isUnavailable}
            onChange={(settlement) => setFilter({ settlement })}
          />
        ) : (
          <MonthPicker
            month={month ?? periods.current_month}
            months={periods.months}
            onChange={(month) => setFilter({ month })}
          />
        ))}
      </Card>
      <ExpenseStatsReport query={statsQuery} isUnavailable={isUnavailable} />
    </section>
  );
}
