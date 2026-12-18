import { Effect, Schema } from "effect";
import { SavedPage } from "../../../packages/spotify-api/saved-library";
import type { SavedFilter } from "../../../packages/spotify-api/saved-library";

class SavedReadFailed extends Schema.TaggedError<SavedReadFailed>()("SavedReadFailed", {}) {}

export function readSavedPage(
  filter: typeof SavedFilter.Type,
  cursor: string | null,
  signal: AbortSignal,
) {
  return Effect.tryPromise({
    try: async () => {
      const params = new URLSearchParams({ ...filter, q: filter.q.trim() });
      if (cursor) {
        params.set("cursor", cursor);
      }
      const response = await fetch(`/api/listening/saved?${params}`, {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      });
      if (!response.ok) {
        throw new SavedReadFailed();
      }
      return Schema.decodeUnknownSync(SavedPage)(await response.json());
    },
    catch: () => new SavedReadFailed(),
  });
}
