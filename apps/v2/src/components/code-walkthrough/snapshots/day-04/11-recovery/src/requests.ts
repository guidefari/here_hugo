import { Effect, Stream } from "effect";
import { makeReply } from "./generation.ts";

export const makeHandler = Effect.fnUntraced(function* (
  log: (line: string) => void,
) {
  const reply = yield* makeReply(log);
  return async (method: string, path: string) => {
    if (path !== "/replies/1") return new Response(null, { status: 404 });
    if (method === "POST") {
      await Effect.runPromise(reply.start);
      return new Response(null, { status: 202 });
    }
    if (method !== "GET") return new Response(null, { status: 405 });
    const body = reply.watch.pipe(
      Stream.map((state) => `${JSON.stringify(state)}\n`),
      Stream.encodeText,
      Stream.toReadableStream,
    );
    return new Response(body, {
      headers: { "content-type": "application/x-ndjson" },
    });
  };
});
