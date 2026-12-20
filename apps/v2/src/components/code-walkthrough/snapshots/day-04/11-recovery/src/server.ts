import { once } from "node:events";
import { createServer } from "node:http";
import { pipeline } from "node:stream/promises";

export async function serve(
  handle: (method: string, path: string) => Promise<Response>,
) {
  const server = createServer(async (request, response) => {
    const { method = "", url = "" } = request;
    console.log(`${method} ${url}`);
    try {
      const result = await handle(method, url);
      response.writeHead(result.status, Object.fromEntries(result.headers));
      if (!result.body) return response.end();
      response.on("close", () => {
        if (!response.writableFinished) console.log("Server: subscriber left");
      });
      await pipeline(result.body, response);
    } catch (error) {
      if (!response.destroyed) {
        response.destroy();
        console.error(error);
      }
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing loopback address");
  return {
    request: (method: string, path: string, signal: AbortSignal) =>
      fetch(`http://127.0.0.1:${address.port}${path}`, { method, signal }),
    close: () => server[Symbol.asyncDispose](),
  };
}
