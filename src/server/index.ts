import { serve } from "bun";
import index from "../index.html";
import { getUsers } from "./routes/users";
import { getCategories } from "./routes/categories";
import { addExpense, deleteExpense, getExpenseById, getExpenses, updateExpense } from "./routes/expenses";
import { handleApi, readJson } from "./http";
import { getBalances } from "./routes/balances";
import { getDashboard } from "./routes/dashboard";
import { getExpenseStats, getExpenseStatsPeriods } from "./routes/expense-stats";
import { validateMutationRequest } from "./request-security";
import { MAX_REQUEST_BODY_SIZE } from "../shared/limits";
import { broadcastDataChanged, createEventStream } from "./events";
import {
  addSettlement,
  cancelSettlement,
  confirmSettlement,
  getPending,
  getSettlements,
  getSettlementExpenses,
  deleteSettlement,
} from "./routes/settlements";

import {
  getRecurringExpenses,
  updateRecurringExpense,
  deleteRecurringExpense,
  synchronizeRecurringExpenses,
  invalidateRecurringScheduleCache,
} from "./routes/recurring-expenses";

function runRecurringExpenses() {
  try {
    synchronizeRecurringExpenses();
  } catch (error) {
    console.error("Nie udało się przetworzyć wydatków cyklicznych.", error);
  }
}

runRecurringExpenses();
setInterval(runRecurringExpenses, 60_000);

const server = serve({
  maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
  routes: {
    "/pwa/manifest.webmanifest": new Response(
      Bun.file(new URL("../pwa/manifest.webmanifest", import.meta.url)),
      { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" } },
    ),
    "/pwa/icons/icon-192.png": new Response(
      Bun.file(new URL("../pwa/icons/icon-192.png", import.meta.url)),
      { headers: { "Cache-Control": "public, max-age=86400" } },
    ),
    "/pwa/icons/icon-512.png": new Response(
      Bun.file(new URL("../pwa/icons/icon-512.png", import.meta.url)),
      { headers: { "Cache-Control": "public, max-age=86400" } },
    ),
    "/pwa/icons/apple-touch-icon.png": new Response(
      Bun.file(new URL("../pwa/icons/apple-touch-icon.png", import.meta.url)),
      { headers: { "Cache-Control": "public, max-age=86400" } },
    ),
    "/service-worker.js": new Response(
      Bun.file(new URL("../service-worker.js", import.meta.url)),
      { headers: { "Content-Type": "text/javascript", "Cache-Control": "no-cache" } },
    ),

    // Serve index.html for all unmatched routes.
    "/*": index,

    "/api/*": () =>
      Response.json(
        { error: "Nie znaleziono endpointu API." },
        { status: 404 },
      ),

    "/api/events": {
      GET(req, server) {
        server.timeout(req, 0);
        return createEventStream(req);
      },
    },

    "/api/dashboard": {
      GET() {
        return handleApi(
          () => Response.json(getDashboard()),
          "Nie można pobrać danych dashboardu.",
        );
      },
    },

    "/api/expense-stats/periods": {
      GET() {
        return handleApi(
          () => Response.json(getExpenseStatsPeriods()),
          "Nie można pobrać okresów statystyk.",
        );
      },
    },

    "/api/expense-stats": {
      GET(req) {
        return handleApi(
          () => {
            const stats = getExpenseStats(new URL(req.url).searchParams);
            if (stats === null) {
              return Response.json({ error: "To rozliczenie nie jest już dostępne." }, { status: 404 });
            }
            return Response.json(stats);
          },
          "Nie można pobrać statystyk wydatków.",
        );
      },
    },

    "/api/expenses": {
      GET() {
        return handleApi(() => {
          return Response.json(getExpenses());
        }, "Nie można pobrać wydatków.");
      },
      async POST(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        return handleApi(async () => {
          const payload = await readJson(req);
          addExpense(payload);
          broadcastDataChanged("expenses", req.headers.get("X-Client-Id"));
          return Response.json(null, { status: 201 });
        }, "Wystąpił błąd. Spróbuj ponownie.");
      },
    },

    "/api/expenses/:id": {
      GET(req) {
        const id = Number(req.params.id);
        if (!Number.isSafeInteger(id) || id <= 0) {
          return Response.json({ error: "Niepoprawne ID wydatku." }, { status: 400 });
        }
        return handleApi(() => {
          const expense = getExpenseById(id);
          if (!expense) {
            return Response.json({ error: "Wydatek nie istnieje." }, { status: 404 });
          }
          return Response.json(expense);
        }, "Nie można pobrać wydatku.");
      },
      async PATCH(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        return handleApi(async () => {
          const id = Number(req.params.id);
          if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: "Niepoprawne ID wydatku." }, { status: 400 });
          if (!updateExpense(id, await readJson(req))) {
            return Response.json({ error: "Wydatek nie istnieje." }, { status: 404 });
          }
          broadcastDataChanged("expenses", req.headers.get("X-Client-Id"));
          return new Response(null, { status: 204 });
        });
      },
      DELETE(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        const id = Number(req.params.id);
        if (!Number.isSafeInteger(id) || id <= 0) {
          return Response.json(
            { error: "Niepoprawne ID wydatku" },
            { status: 400 },
          );
        }
        return handleApi(() => {
          const deleted = deleteExpense(id);
          if (!deleted) {
            return Response.json(
              { error: "Wystąpił błąd. Nie można usunąć wydatku" },
              { status: 404 },
            );
          }
          broadcastDataChanged("expenses", req.headers.get("X-Client-Id"));
          return new Response(null, { status: 204 });
        }, "Wystąpił błąd. Spróbuj ponownie.");
      },
    },

    "/api/recurring-expenses": {
      GET() {
        return handleApi(() => Response.json(getRecurringExpenses()), "Nie można pobrać wydatków cyklicznych.");
      },
    },

    "/api/recurring-expenses/:id": {
      async PATCH(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        return handleApi(async () => {
          const id = Number(req.params.id);
          if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: "Niepoprawne ID cyklu." }, { status: 400 });
          const updated = updateRecurringExpense(id, await readJson(req));
          if (!updated) return Response.json({ error: "Cykl nie istnieje." }, { status: 404 });
          broadcastDataChanged("recurring", req.headers.get("X-Client-Id"));
          return new Response(null, { status: 204 });
        });
      },
      DELETE(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        return handleApi(() => {
          const id = Number(req.params.id);
          if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: "Niepoprawne ID cyklu." }, { status: 400 });
          if (!deleteRecurringExpense(id)) return Response.json({ error: "Cykl nie istnieje." }, { status: 404 });
          broadcastDataChanged("recurring", req.headers.get("X-Client-Id"));
          return new Response(null, { status: 204 });
        });
      },
    },

    "/api/categories": {
      GET() {
        return handleApi(
          () => Response.json(getCategories(), { headers: { "Cache-Control": "private, max-age=3600" } }),
          "Nie można pobrać kategorii.",
        );
      },
    },

    "/api/users": {
      GET() {
        return handleApi(() => {
          return Response.json(getUsers());
        }, "Nie można pobrać użytkowników.");
      },
    },

    "/api/balances": {
      GET() {
        return handleApi(() => {
          return Response.json(getBalances());
        }, "Nie można pobrać sald.");
      },
    },

    "/api/settlements": {
      GET(req) {
        return handleApi(() => {
          const limitParam = new URL(req.url).searchParams.get("limit");
          const limit = limitParam === null ? undefined : Number(limitParam);
          return Response.json(getSettlements(limit));
        }, "Nie można pobrać historii rozliczeń.");
      },
      async POST(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        return handleApi(async () => {
          const payload = await readJson(req);
          synchronizeRecurringExpenses();
          addSettlement(payload);
          broadcastDataChanged("settlements", req.headers.get("X-Client-Id"));
          return Response.json(null, { status: 201 });
        }, "Wystąpił błąd. Spróbuj ponownie.");
      },
    },
    "/api/settlements/:id/expenses": {
      GET(req) {
        return handleApi(() => {
          const expenses = getSettlementExpenses(Number(req.params.id));
          if (expenses === null) {
            return Response.json(
              { error: "Rozliczenie nie istnieje." },
              { status: 404 },
            );
          }
          return Response.json(expenses);
        }, "Nie można pobrać wydatków rozliczenia.");
      },
    },
    "/api/settlements/pending": {
      GET() {
        return handleApi(() => {
          return Response.json(getPending());
        }, "Nie można pobrać oczekującego rozliczenia.");
      },
    },
    "/api/settlements/:id/cancel": {
      async POST(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        return handleApi(async () => {
          const payload = await readJson(req);
          cancelSettlement(Number(req.params.id), payload);
          broadcastDataChanged("settlements", req.headers.get("X-Client-Id"));
          invalidateRecurringScheduleCache();
          runRecurringExpenses();
          return new Response(null, { status: 204 });
        }, "Wystąpił błąd. Spróbuj ponownie.");
      },
    },
    "/api/settlements/:id": {
      DELETE(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        const id = Number(req.params.id);
        if (!Number.isSafeInteger(id) || id <= 0) {
          return Response.json(
            { error: "Niepoprawne ID rozliczenia" },
            { status: 400 },
          );
        }
        return handleApi(() => {
          const deleted = deleteSettlement(id);
          if (!deleted) {
            return Response.json(
              { error: "Wystąpił błąd. Nie można usunąć rozliczenia" },
              { status: 404 },
            );
          }
          broadcastDataChanged("settlements", req.headers.get("X-Client-Id"));
          return new Response(null, { status: 204 });
        }, "Wystąpił błąd. Spróbuj ponownie.");
      },
    },
    "/api/settlements/:id/confirm": {
      async POST(req) {
        const rejected = validateMutationRequest(req);
        if (rejected) return rejected;
        return handleApi(async () => {
          const payload = await readJson(req);
          confirmSettlement(Number(req.params.id), payload);
          broadcastDataChanged("settlements", req.headers.get("X-Client-Id"));
          invalidateRecurringScheduleCache();
          runRecurringExpenses();
          return Response.json(null, { status: 201 });
        }, "Wystąpił błąd. Spróbuj ponownie.");
      },
    },
  },

  development: process.env.NODE_ENV !== "production" && {
    // Enable browser hot reloading in development
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Serwer działa pod adresem ${server.url}`);
