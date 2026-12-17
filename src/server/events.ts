const clients = new Set<(message: string) => void>();
const encoder = new TextEncoder();

export function broadcastDataChanged() {
  for (const send of clients) {
    send("event: data-changed\ndata: {}\n\n");
  }
}

export function createEventStream(req: Request): Response {
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let ping: ReturnType<typeof setInterval> | undefined;

      const send = (message: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(message));
        } catch {
          cleanup();
        }
      };

      cleanup = () => {
        if (closed) return;
        closed = true;
        clients.delete(send);
        clearInterval(ping);
        req.signal.removeEventListener("abort", cleanup);
        try {
          controller.close();
        } catch {}
      };

      if (req.signal.aborted) {
        cleanup();
        return;
      }

      clients.add(send);
      req.signal.addEventListener("abort", cleanup, { once: true });
      ping = setInterval(() => send("event: heartbeat\ndata: {}\n\n"), 3_000);
      send(": connected\n\n");
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
