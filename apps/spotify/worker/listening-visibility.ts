import { Effect } from "effect";
import { visibleListening } from "../../../packages/spotify-api/listening";
import { parseHidden } from "./parsed-cache";
import type { Store } from "./poll";

export function listeningVisibility(current: Store) {
  return Effect.tryPromise(() => current.get("listening:hidden")).pipe(
    Effect.flatMap((raw) =>
      raw === null ? Effect.succeed(visibleListening) : Effect.try(() => parseHidden(raw)),
    ),
  );
}
