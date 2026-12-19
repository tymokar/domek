import { useEffect, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { clientId } from "./api";

const connectionTimeout = 40_000;
const connectingIndicatorDelay = 1_000;
const offlineDisconnectDelay = 3_000;
type ConnectionStatus = "connected" | "connecting" | "disconnected";
type DataChangeScope = "expenses" | "recurring" | "settlements" | "all";

type EventPayload = {
  version?: number;
  scope?: DataChangeScope;
  origin?: string;
};

function parsePayload(raw: string): EventPayload {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      return parsed as EventPayload;
    }
  } catch {}
  return {};
}

function invalidateForScope(queryClient: QueryClient, scope: DataChangeScope) {
  const keys: string[][] = [];
  switch (scope) {
    case "expenses":
      keys.push(["dashboard"], ["expense-stats"]);
      break;
    case "recurring":
      keys.push(["recurring-expenses"], ["dashboard"], ["expense-stats"]);
      break;
    case "settlements":
      keys.push(
        ["dashboard"],
        ["pending-settlement"],
        ["settlements"],
        ["settlement-expenses"],
        ["recurring-expenses"],
        ["expense-stats"],
      );
      break;
    case "all":
      keys.push(
        ["dashboard"],
        ["pending-settlement"],
        ["recurring-expenses"],
        ["settlements"],
        ["settlement-expenses"],
        ["expense-stats"],
      );
      break;
  }
  for (const queryKey of keys) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useDataEvents() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ConnectionStatus>("connected");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let events: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let indicatorTimer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let lastSeenVersion: number | null = null;

    function stop() {
      clearTimeout(timer);
      clearTimeout(indicatorTimer);
      events?.close();
      events = null;
    }

    function markOffline() {
      stop();
      if (document.hidden) return;
      setStatus((current) => (current === "disconnected" ? "disconnected" : "connecting"));
      timer = setTimeout(() => {
        if (!document.hidden && !navigator.onLine) {
          failures = 3;
          setStatus("disconnected");
        }
      }, offlineDisconnectDelay);
    }

    function connect() {
      stop();
      if (document.hidden) return;
      if (!navigator.onLine) {
        markOffline();
        return;
      }

      const source = new EventSource("/api/events");
      events = source;

      function failed() {
        if (events !== source) return;
        stop();
        if (document.hidden) return;
        if (!navigator.onLine) {
          markOffline();
          return;
        }
        failures++;
        setStatus((current) =>
          failures >= 3 || current === "disconnected" ? "disconnected" : "connecting",
        );
        timer = setTimeout(connect, Math.min(1_000 * failures, 5_000));
      }

      function expectMessage() {
        clearTimeout(timer);
        timer = setTimeout(failed, connectionTimeout);
      }

      function markConnected() {
        clearTimeout(indicatorTimer);
        failures = 0;
        setStatus("connected");
        expectMessage();
      }

      source.addEventListener("connected", (event) => {
        if (events !== source) return;
        markConnected();
        const { version } = parsePayload((event as MessageEvent<string>).data);
        if (typeof version === "number") {
          const changedWhileAway = lastSeenVersion !== null && version !== lastSeenVersion;
          lastSeenVersion = version;
          if (changedWhileAway) {
            invalidateForScope(queryClient, "all");
          }
        }
      });

      source.addEventListener("data-changed", (event) => {
        if (events !== source) return;
        markConnected();
        const { version, scope = "all", origin } = parsePayload((event as MessageEvent<string>).data);
        if (typeof version === "number") {
          lastSeenVersion = version;
        }
        // The originating tab already invalidated its affected queries in mutation onSuccess.
        if (origin === clientId) return;
        invalidateForScope(queryClient, scope);
      });

      source.addEventListener("heartbeat", () => {
        if (events === source) expectMessage();
      });
      source.addEventListener("error", failed);

      if (failures === 0) {
        indicatorTimer = setTimeout(() => {
          if (events === source) {
            setStatus((current) => (current === "disconnected" ? "disconnected" : "connecting"));
          }
        }, connectingIndicatorDelay);
      }
      expectMessage();
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        stop();
      } else {
        failures = 0;
        connect();
      }
    }

    function handleOnline() {
      failures = 0;
      connect();
    }

    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) handleOnline();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", markOffline);
    connect();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", markOffline);
      stop();
    };
  }, [queryClient, attempt]);

  return {
    status,
    retry: () => {
      setStatus("connecting");
      setAttempt((previous) => previous + 1);
    },
  };
}
