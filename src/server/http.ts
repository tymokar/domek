import { ConflictError, ValidationError } from "../shared/types";

export async function handleApi(
  action: () => Response | Promise<Response>,
  fallback = "Wystąpił błąd. Spróbuj ponownie.",
): Promise<Response> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof ConflictError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof ValidationError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error(error);
    return Response.json({ error: fallback }, { status: 500 });
  }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("Treść żądania musi zawierać poprawny JSON.");
  }
}
