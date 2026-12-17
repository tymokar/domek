import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

const connectionTimeout = 8_000;
const connectingIndicatorDelay = 1_000;
const offlineDisconnectDelay = 3_000;
type ConnectionStatus = "connected" | "connecting" | "disconnected";

export function useDataEvents() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ConnectionStatus>("connected");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let events: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let indicatorTimer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;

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

      function refresh() {
        if (events !== source) return;
        clearTimeout(indicatorTimer);
        failures = 0;
        setStatus("connected");
        expectMessage();
        void queryClient.invalidateQueries();
      }

      source.addEventListener("open", refresh);
      source.addEventListener("data-changed", refresh);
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
