import { Effect, Schema } from "effect";
import { HttpClientRequest, HttpClientResponse } from "effect/http";
import { TagEdit, TagState, ownerTags } from "../../../packages/spotify-api/library-tags";

export const LibraryTagEditor = Schema.Struct({
  target: TagState,
  broad: Schema.String,
  sounds: Schema.String,
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
});
export type LibraryTagEditor = typeof LibraryTagEditor.Type;
export class TagEditFailed extends Schema.TaggedError<TagEditFailed>()("TagEditFailed", {
  reason: Schema.Literals([
    "denied",
    "conflict",
    "unavailable",
    "invalid",
    "transport",
    "decoding",
  ]),
}) {}

export function splitTags(text: string): ReadonlyArray<string> {
  return [
    ...new Set(
      text
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  ];
}

export const saveLibraryTags = Effect.fn("LibraryTags.save")(function* (edit: TagEdit) {
  const valid = yield* Schema.decodeUnknownEffect(TagEdit)(edit).pipe(
    Effect.mapError(() => new TagEditFailed({ reason: "invalid" })),
  );
  const send = Effect.tryPromise({
    try: (signal) =>
      fetch("/api/owner/tags", {
        method: "PUT",
        credentials: "same-origin",
        redirect: "manual",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "X-Owner-Control": "1" },
        body: JSON.stringify(valid),
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      }),
    catch: () => new TagEditFailed({ reason: "transport" }),
  });
  const state = yield* Effect.acquireUseRelease(
    send,
    (web) => {
      if (web.type === "opaqueredirect") {
        return Effect.fail(new TagEditFailed({ reason: "denied" }));
      }
      const response = HttpClientResponse.fromWeb(HttpClientRequest.put("/api/owner/tags"), web);
      return HttpClientResponse.matchStatus(response, {
        200: (success) =>
          HttpClientResponse.schemaBodyJson(TagState)(success).pipe(
            Effect.mapError(() => new TagEditFailed({ reason: "decoding" })),
          ),
        401: () => Effect.fail(new TagEditFailed({ reason: "denied" })),
        403: () => Effect.fail(new TagEditFailed({ reason: "denied" })),
        409: () => Effect.fail(new TagEditFailed({ reason: "conflict" })),
        orElse: () => Effect.fail(new TagEditFailed({ reason: "unavailable" })),
      });
    },
    (web) =>
      Effect.tryPromise(async () => {
        if (web.body && !web.bodyUsed) {
          await web.body.cancel();
        }
      }).pipe(Effect.ignore),
  );
  if (state.key !== edit.key || state.revision !== edit.revision + 1) {
    return yield* new TagEditFailed({ reason: "decoding" });
  }
  const expected = edit.tags === null ? null : ownerTags(edit.tags);
  if (
    state.overridden !== (expected !== null) ||
    JSON.stringify(state.assignment) !== JSON.stringify(expected)
  ) {
    return yield* new TagEditFailed({ reason: "decoding" });
  }
  return state;
});
