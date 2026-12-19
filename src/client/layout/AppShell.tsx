import { lazy, Suspense } from "react";
import type { Dashboard, Settlement, User } from "@/shared/types";
import { BottomNav } from "./BottomNav";
import { Navigate, Outlet, Route, Routes, useLocation, useMatch } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmProvider } from "../components/ConfirmDialog";
import { getDashboard } from "../features/dashboard";
import { PendingSettlement } from "../features/PendingSettlement";
import { getPendingSettlement } from "../features/settlements";
import { ExpensePage } from "../pages/ExpensePage";

const MorePage = lazy(() => import("../pages/MorePage").then((m) => ({ default: m.MorePage })));
const RecurringExpensesPage = lazy(() =>
  import("../pages/RecurringExpensesPage").then((m) => ({ default: m.RecurringExpensesPage })),
);
const HistoryPage = lazy(() => import("../pages/HistoryPage").then((m) => ({ default: m.HistoryPage })));
const ExpenseStatsPage = lazy(() =>
  import("../pages/ExpenseStatsPage").then((m) => ({ default: m.ExpenseStatsPage })),
);

function SettlementGate(props: { currentUser: User; otherUser: User }) {
  const { key } = useLocation();
  const needsDashboard = useMatch("/wydatki") !== null;
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery<Dashboard | Settlement | null>({
    queryKey: needsDashboard ? ["dashboard"] : ["pending-settlement"],
    queryFn: needsDashboard ? getDashboard : getPendingSettlement,
    staleTime: 30_000,
  });

  if (data === undefined) {
    return (
      <section className="stack">
        <h1 className="page-title">Rozliczenie</h1>
        {isPending ? (
          <p className="status-message" role="status">Ładowanie stanu rozliczenia...</p>
        ) : (
          <p className="status-message status-error" role="alert">
            {error?.message ?? "Nie można pobrać stanu rozliczenia."}
          </p>
        )}
      </section>
    );
  }

  const pendingSettlement = data && "pendingSettlement" in data ? data.pendingSettlement : data;
  if (pendingSettlement) {
    return (
      <PendingSettlement
        settlement={pendingSettlement}
        currentUser={props.currentUser}
        otherUser={props.otherUser}
        onSuccess={async () => {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
            queryClient.invalidateQueries({ queryKey: ["pending-settlement"] }),
            queryClient.invalidateQueries({ queryKey: ["settlements"] }),
            queryClient.invalidateQueries({ queryKey: ["settlement-expenses"] }),
            queryClient.invalidateQueries({ queryKey: ["recurring-expenses"] }),
          ]);
        }}
      />
    );
  }

  return (
    <ConfirmProvider key={key}>
      <Outlet context={{ data, error }} />
    </ConfirmProvider>
  );
}

export function AppShell(props: {
  currentUser: User;
  otherUser: User;
  onSwitchUser: () => void;
}) {
  return (
    <>
      <main
        id="main"
        className="page-container with-bottom-nav h-dvh overflow-y-auto"
      >
        <Suspense fallback={<p className="status-message" role="status">Ładowanie…</p>}>
          <Routes>
            <Route path="/" element={<Navigate to="/wydatki" replace />} />
            <Route element={<SettlementGate currentUser={props.currentUser} otherUser={props.otherUser} />}>
              <Route
                path="/wydatki"
                element={<ExpensePage otherUser={props.otherUser} currentUser={props.currentUser} />}
              />
              <Route
                path="/cykliczne"
                element={<RecurringExpensesPage users={[props.currentUser, props.otherUser]} />}
              />
              <Route path="/wiecej/historia" element={<HistoryPage currentUserId={props.currentUser.id} />} />
            </Route>
            <Route path="/statystyki" element={<ExpenseStatsPage />} />
            <Route
              path="/wiecej"
              element={
                <MorePage
                  currentUser={props.currentUser}
                  otherUser={props.otherUser}
                  onSwitchUser={props.onSwitchUser}
                />
              }
            />
            <Route path="/wydatki/cykliczne" element={<Navigate to="/cykliczne" replace />} />
            <Route path="/historia" element={<Navigate to="/wiecej/historia" replace />} />
            <Route path="/konto" element={<Navigate to="/wiecej" replace />} />
            <Route path="/wydatki/statystyki" element={<Navigate to="/statystyki" replace />} />
            <Route path="*" element={<h1 className="page-title">Nie znaleziono strony.</h1>} />
          </Routes>
        </Suspense>
      </main>
      <BottomNav />
    </>
  );
}
