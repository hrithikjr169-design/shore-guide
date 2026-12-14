import { cloudDemo, requireCloudOperator } from "@/lib/cloudAccess";
import { getPiSnapshot, subscribePiEvents } from "@/lib/piStore";

export async function GET(request: Request) {
  const denied=requireCloudOperator(request); if (denied) return denied;
  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendSnapshot = () => {
        try {
          const payload = JSON.stringify(getPiSnapshot());
          controller.enqueue(encoder.encode(`event: snapshot\ndata: ${payload}\n\n`));
        } catch {
          // Stream closed
        }
      };

      sendSnapshot();

      const unsubscribe = subscribePiEvents((snap) => {
        try {
          controller.enqueue(
            encoder.encode(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`)
          );
        } catch {
          unsubscribe();
        }
      });

      const heartbeat = setInterval(() => {
        try {
          if(cloudDemo&&requireCloudOperator(request)){cleanup?.();controller.close();return;}
          controller.enqueue(encoder.encode(`: keepalive\n\n`));
        } catch {
          clearInterval(heartbeat);
        }
      }, 15000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
        try {
          controller.close();
        } catch {
          // ignore already closed
        }
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
