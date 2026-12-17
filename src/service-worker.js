const connectionErrorPage = `<!doctype html>
<html lang="pl">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#f2eae3">
    <title>Domek – Brak połączenia</title>
    <style>
      :root {
        color-scheme: light;
        --background: #f2eae3;
        --foreground: #41413f;
        --card: #fbf6f2;
        --border: #dcd2c9;
        --primary: #535754;
        --primary-foreground: #fcf9f5;
        background: var(--background);
      }
      :root.dark {
        color-scheme: dark;
        --background: #282826;
        --foreground: #ece8e1;
        --card: #363633;
        --border: #51514a;
        --primary: #c7c3b8;
        --primary-foreground: #32332e;
      }
      body {
        margin: 0;
        min-height: 100vh;
        min-height: 100dvh;
        display: grid;
        place-items: center;
        padding: max(1.25rem, env(safe-area-inset-top)) max(1.25rem, env(safe-area-inset-right))
          max(1.25rem, env(safe-area-inset-bottom)) max(1.25rem, env(safe-area-inset-left));
        box-sizing: border-box;
        color: var(--foreground);
        font: 1rem/1.5 system-ui, sans-serif;
      }
      main {
        width: min(100%, 24rem);
        box-sizing: border-box;
        padding: 1.5rem;
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: 0.625rem;
        text-align: center;
      }
      h1 { margin: 0; font-size: 1.25rem; }
      p { margin: 0.75rem 0 1.25rem; }
      button {
        padding: 0.65rem 1rem;
        border: 0;
        border-radius: 0.625rem;
        background: var(--primary);
        color: var(--primary-foreground);
        font: inherit;
        cursor: pointer;
      }
    </style>
    <script>
      const root = document.documentElement;
      let theme;
      try {
        theme = localStorage.getItem("theme");
      } catch {}
      const isDark = theme === "dark" || (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
      root.classList.toggle("dark", isDark);
      const background = getComputedStyle(root).getPropertyValue("--background").trim();
      document.querySelector('meta[name="theme-color"]').content = background;
    </script>
  </head>
  <body>
    <main>
      <h1>Brak połączenia z aplikacją</h1>
      <p>Sprawdź połączenie z siecią i spróbuj ponownie.</p>
      <button type="button" onclick="location.reload()">Spróbuj ponownie</button>
    </main>
  </body>
</html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(request, {
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(5_000)]),
    }).catch(() => new Response(connectionErrorPage, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    })),
  );
});
