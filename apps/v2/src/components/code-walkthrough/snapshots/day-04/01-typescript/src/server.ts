import { createServer } from "node:http";
import { once } from "node:events";
import { chunks, intervalMs } from "./script.ts";
import type { Mode } from "./script.ts";

export async function serve(mode: Mode, emit: (line: string) => void) {
  const responses: Promise<void>[] = [];
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.flushHeaders();
    const parts = chunks(mode);
    let index = 0;
    const timer = setInterval(() => {
      const part = parts[index++];
      if (part) response.write(part);
      else {
        clearInterval(timer);
        if (mode === "disconnect") response.end();
      }
    }, intervalMs);
    responses.push(
      new Promise<void>((resolve) => {
        response.once("close", () => {
          clearInterval(timer);
          emit("Server stopped sending data.");
          resolve();
        });
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string")
    throw new Error("Missing loopback address");
  return {
    url: `http://127.0.0.1:${address.port}/reply`,
    async close() {
      const closed = new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      server.closeAllConnections();
      await closed;
      await Promise.all(responses);
    },
  };
}
