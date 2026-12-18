import { Effect, Schema } from "effect";
import { ListeningVisibility, visibleListening } from "../../../packages/spotify-api/listening";
import type { Store } from "./poll";

export function listeningVisibility(current: Store) {
  return Effect.tryPromise(() => current.get("listening:hidden")).pipe(
    Effect.flatMap((raw) =>
      raw === null
        ? Effect.succeed(visibleListening)
        : Schema.decodeUnknownEffect(Schema.fromJsonString(ListeningVisibility))(raw),
    ),
  );
}
