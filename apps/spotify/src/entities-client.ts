import { Effect, Schema } from "effect";
import { EntityPage } from "../../../packages/spotify-api/listening";
import type { EntityKind } from "../../../packages/spotify-api/listening";
import { monthOffset } from "./route";

export class EntitiesReadFailed extends Schema.TaggedError<EntitiesReadFailed>()(
  "EntitiesReadFailed",
  {},
) {}

export function readEntityPage(
  kind: typeof EntityKind.Type,
  month: string,
  cursor: string | null,
  signal: AbortSignal,
) {
  return Effect.tryPromise({
    try: async () => {
      const params = new URLSearchParams({ kind, month, offset: String(monthOffset(month)) });
      if (cursor) {
        params.set("cursor", cursor);
      }
      const response = await fetch(`/api/listening/entities?${params}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
        cache: "no-store",
      });
      if (!response.ok) {
        throw new EntitiesReadFailed();
      }
      return Schema.decodeUnknownSync(EntityPage)(await response.json());
    },
    catch: () => new EntitiesReadFailed(),
  });
}
