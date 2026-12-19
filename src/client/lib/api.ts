export const clientId =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api(
  url: string,
  options?: RequestInit,
): Promise<Response> {
  const method = (options?.method ?? "GET").toUpperCase();
  let nextOptions = options;
  if (method !== "GET" && method !== "HEAD") {
    const headers = new Headers(options?.headers);
    headers.set("X-Client-Id", clientId);
    nextOptions = { ...options, headers };
  }
  const response = await fetch(url, nextOptions);
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : `Żądanie nie powiodło się (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return response;
}
