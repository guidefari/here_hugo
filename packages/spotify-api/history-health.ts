import type { D1Database } from "@cloudflare/workers-types";
import { Schema } from "effect";

const timestamp = Schema.decodeUnknownOption(Schema.Int);

export async function historyHealth(request: Request, db: D1Database | undefined, now: number) {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET, HEAD" } });
  }
  const at = timestamp(
    await db
      ?.prepare("SELECT last_success_at FROM history_sync WHERE source = 'spotify'")
      .first("last_success_at")
      .catch(() => null),
  );
  const healthy = at._tag === "Some" && at.value <= now && now - at.value < 900_000;
  return new Response(null, { status: healthy ? 204 : 503, headers });
}
