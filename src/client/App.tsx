import { useEffect, useState } from "react";
import "./index.css";
import type { User } from "@/shared/types";
import { getUsers } from "./features/users";
import { getDashboard } from "./features/dashboard";
import { getPendingSettlement } from "./features/settlements";
import { SetupNotice } from "./features/SetupNotice";
import { UserPicker } from "./features/UserPicker";
import { AppShell } from "./layout/AppShell";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router";
import { useDataEvents } from "./lib/useDataEvents";
import { Button } from "./components/Button";
import { Card } from "./components/Card";

export function App() {
  const { status, retry } = useDataEvents();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();

  const [selectedUserID, setSelectedUserID] = useState<number | null>(() => {
    try {
      const savedId = localStorage.getItem("selctedUserID");
      return savedId === null ? null : Number(savedId);
    } catch {
      return null;
    }
  });

  // Prefetch the active route's gate query in parallel with /api/users to eliminate the initial waterfall.
  useEffect(() => {
    if (selectedUserID === null) return;
    if (pathname === "/" || pathname === "/wydatki") {
      void queryClient.prefetchQuery({
        queryKey: ["dashboard"],
        queryFn: getDashboard,
        staleTime: 30_000,
      });
    } else if (pathname === "/cykliczne" || pathname === "/wiecej/historia") {
      void queryClient.prefetchQuery({
        queryKey: ["pending-settlement"],
        queryFn: getPendingSettlement,
        staleTime: 30_000,
      });
    }
  }, [queryClient, pathname, selectedUserID]);

  function selectUser(user: User) {
    try {
      localStorage.setItem("selctedUserID", String(user.id));
    } catch {}
    setSelectedUserID(user.id);
  }

  const {
    data: users,
    isPending,
    error,
  } = useQuery({ queryKey: ["users"], queryFn: getUsers, staleTime: Infinity });

  if (status === "disconnected") {
    return (
      <main className="centered-layout">
        <Card className="account-picker stack text-center">
          <h1 className="page-title">Brak połączenia z aplikacją</h1>
          <p>Sprawdź połączenie z siecią i spróbuj ponownie.</p>
          <Button className="self-center" onClick={retry}>
            Spróbuj ponownie
          </Button>
        </Card>
      </main>
    );
  }

  if (isPending) {
    return (
      <p className="status-message status-message-fullscreen" role="status">
        Ładowanie użytkowników...
      </p>
    );
  }

  if (users === undefined)
    return (
      <p
        className="status-message status-message-fullscreen status-error"
        role="alert"
      >
        {error?.message ?? "Nie można pobrać użytkowników"}
      </p>
    );
  if (users.length < 2) return <SetupNotice />;
  if (users.length > 2)
    return (
      <p
        className="status-message status-message-fullscreen status-error"
        role="alert"
      >
        Twoja baza danych posiada więcej niż 2 użytkowników
      </p>
    );

  const selectedUser = users.find((user) => user.id === selectedUserID);

  if (!selectedUser) {
    return <UserPicker users={users} onSelect={selectUser} />;
  } else {
    const otherUser = users.find((user) => user.id !== selectedUser.id);
    if (!otherUser) {
      return (
        <p
          className="status-message status-message-fullscreen status-error"
          role="alert"
        >
          Nie znaleziono drugiego użytkownika.
        </p>
      );
    }
    return (
      <>
        {status === "connecting" && <p className="connection-status" role="status">Łączenie…</p>}
        <AppShell
          currentUser={selectedUser}
          otherUser={otherUser}
          onSwitchUser={() => selectUser(otherUser)}
        />
      </>
    );
  }
}

export default App;
