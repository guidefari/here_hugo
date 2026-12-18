import { Effect, Schema } from "effect";
import { ListeningPage } from "../../../packages/spotify-api/listening";
import type { ListeningDays } from "../../../packages/spotify-api/listening";

export class ListeningReadFailed extends Schema.TaggedError<ListeningReadFailed>()(
  "ListeningReadFailed",
  {},
) {}

export function readListeningPage(
  days: typeof ListeningDays.Type,
  cursor: string | null,
  signal: AbortSignal,
) {
  return Effect.tryPromise({
    try: async () => {
      const params = new URLSearchParams({ days });
      if (cursor) {
        params.set("cursor", cursor);
      }
      const response = await fetch(`/api/listening?${params}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
        cache: "no-store",
      });
      if (!response.ok) {
        throw new ListeningReadFailed();
      }
      return Schema.decodeUnknownSync(ListeningPage)(await response.json());
    },
    catch: () => new ListeningReadFailed(),
  });
}
