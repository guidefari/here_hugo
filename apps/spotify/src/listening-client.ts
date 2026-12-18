import { Effect, Schema } from "effect";
import { ListeningArchivePage } from "../../../packages/spotify-api/listening";

export class ListeningReadFailed extends Schema.TaggedError<ListeningReadFailed>()(
  "ListeningReadFailed",
  {},
) {}

export function readListeningPage(cursor: string | null, signal: AbortSignal) {
  return Effect.tryPromise({
    try: async () => {
      const params = new URLSearchParams();
      if (cursor) {
        params.set("cursor", cursor);
      }
      const response = await fetch(`/api/listening/archive?${params}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
        cache: "no-store",
      });
      if (!response.ok) {
        throw new ListeningReadFailed();
      }
      return Schema.decodeUnknownSync(ListeningArchivePage)(await response.json());
    },
    catch: () => new ListeningReadFailed(),
  });
}
