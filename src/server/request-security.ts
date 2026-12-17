const port =
  process.env.BUN_PORT ?? process.env.PORT ?? process.env.NODE_PORT ?? "3000";
function readAllowedOrigin(): string {
  let url: URL;
  try {
    url = new URL(process.env.APP_ORIGIN ?? `http://localhost:${port}`);
  } catch {
    throw new Error("Niepoprawna konfiguracja APP_ORIGIN lub portu serwera. Podaj poprawny adres HTTP/HTTPS.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Niepoprawna konfiguracja APP_ORIGIN. Wymagany jest adres HTTP/HTTPS.");
  }
  return url.origin;
}

export const allowedOrigin = readAllowedOrigin();

export function validateMutationRequest(
  req: Request,
  origin = allowedOrigin,
): Response | null {
  if (req.headers.get("Origin") !== origin) {
    return Response.json(
      { error: "Niedozwolone źródło żądania." },
      { status: 403 },
    );
  }
  if (req.method === "POST" || req.method === "PATCH") {
    const contentType = req.headers
      .get("Content-Type")
      ?.split(";")[0]
      ?.trim()
      .toLowerCase();
    if (contentType !== "application/json") {
      return Response.json(
        { error: "Wymagany Content-Type: application/json." },
        { status: 415 },
      );
    }
  }
  return null;
}
