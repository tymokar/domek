import { Button } from "@/client/components/Button";
import { Card } from "@/client/components/Card";
import { getLatestSettlement, settlementTitle } from "@/client/features/settlements";
import { setTheme } from "@/client/lib/theme";
import type { SettlementSummary, User } from "@/shared/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, History, LogOut, Moon, Sun } from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router";

export function MorePage(props: {
  currentUser: User;
  otherUser: User;
  onSwitchUser: () => void;
}) {
  const historyTitleId = useId();
  const historySubtitleId = useId();
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains("dark"),
  );
  const queryClient = useQueryClient();
  const cachedSettlements = queryClient.getQueryData<SettlementSummary[]>(["settlements"]);
  const latestSettlementQuery = useQuery({
    queryKey: ["settlements", "latest"],
    queryFn: getLatestSettlement,
    initialData: cachedSettlements ? (cachedSettlements[0] ?? null) : undefined,
    staleTime: 30_000,
  });

  function toggleTheme() {
    const nextIsDark = !isDark;
    setTheme(nextIsDark ? "dark" : "light");
    setIsDark(nextIsDark);
  }

  let historySubtitle;
  const latestSettlement = latestSettlementQuery.data;
  if (latestSettlement) historySubtitle = `Ostatnie: ${settlementTitle(latestSettlement)}`;
  else if (latestSettlement === null) historySubtitle = "Brak przeszłych rozliczeń";

  return (
    <div className="stack">
      <h1 className="page-title">Więcej</h1>
      <Link
        to="/wiecej/historia"
        className="card navigation-card"
        aria-labelledby={historyTitleId}
        aria-describedby={historySubtitle ? historySubtitleId : undefined}
      >
        <History size={20} aria-hidden="true" className="text-muted-foreground" />
        <span className="navigation-card-label">
          <strong id={historyTitleId}>Historia rozliczeń</strong>
          {historySubtitle && <span id={historySubtitleId} className="text-muted-foreground">{historySubtitle}</span>}
        </span>
        <ChevronRight size={20} aria-hidden="true" className="text-muted-foreground" />
      </Link>
      <section className="stack stack-compact" aria-labelledby="settings-heading">
        <h2 className="page-title" id="settings-heading">Ustawienia</h2>
        <Card className="settings-card">
          <div className="settings-row">
            <span className="flex items-center gap-2 font-medium">
              {isDark ? (
                <Moon size={20} aria-hidden="true" />
              ) : (
                <Sun size={20} aria-hidden="true" />
              )}
              {isDark ? "Tryb ciemny" : "Tryb jasny"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              aria-label="Tryb ciemny"
              className="theme-switch"
              onClick={toggleTheme}
            >
              <span className="theme-switch-thumb" />
            </button>
          </div>
          <div className="settings-row">
            <span className="font-medium">
              Zalogowany użytkownik: {props.currentUser.name}
            </span>
            <Button variant="secondary" size="sm" onClick={props.onSwitchUser}>
              <LogOut size={17} aria-hidden="true" />
              Zmień na {props.otherUser.name}
            </Button>
          </div>
        </Card>
      </section>
    </div>
  );
}
