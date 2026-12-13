import { getPiSnapshot, subscribePiEvents } from "@/lib/piStore";

export async function GET(request: Request) {
  const token = process.env.SHORE_GUIDE_API_TOKEN;
  const auth = request.headers.get("authorization");
  if (!token || (auth !== "Bearer " + token && auth !== "Basic " + Buffer.from("operator:" + token).toString("base64"))) {
    return new Response(JSON.stringify({ok:false,error:"Unauthorized"}), {status:401,headers:{"Content-Type":"application/json","WWW-Authenticate": "Basic realm=\"Shore Guide\""}});
  }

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
