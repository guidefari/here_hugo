import { Effect, Option, Schema } from "effect";
import type { D1Database } from "@cloudflare/workers-types";
import type { JWTVerifyGetKey } from "jose";
import { TagEdit, ownerTags } from "../../../packages/spotify-api/library-tags";
import { writeTagOverride } from "../../../packages/spotify-api/library-tags-d1";
import { BandcampAccess, accessKeys, requireOwner } from "./bandcamp-access";
import type { OwnerPlayerEnv } from "./owner-player";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const decodeAccess = Schema.decodeUnknownOption(BandcampAccess);
const decodeEdit = Schema.decodeUnknownEffect(Schema.fromJsonString(TagEdit), {
  onExcessProperty: "error",
});
class TagInputInvalid extends Schema.TaggedError<TagInputInvalid>()("TagInputInvalid", {}) {}
class TagBodyTooLarge extends Schema.TaggedError<TagBodyTooLarge>()("TagBodyTooLarge", {}) {}

const readBody = Effect.fn("LibraryTags.readEditBody")(function* (request: Request) {
  const body = yield* Effect.tryPromise({
    try: async () => {
      if (!request.body) {
        return "";
      }
      const reader = request.body.getReader();
      const chunks: Array<Uint8Array> = [];
      let length = 0;
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) {
            break;
          }
          length += chunk.value.byteLength;
          if (length > 8192) {
            await reader.cancel();
            return null;
          }
          chunks.push(chunk.value);
        }
      } finally {
        reader.releaseLock();
      }
      const bytes = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return new TextDecoder().decode(bytes);
    },
    catch: () => new TagInputInvalid(),
  });
  if (body === null) {
    return yield* new TagBodyTooLarge();
  }
  return body;
});

export async function ownerTagsResponse(
  request: Request,
  env: OwnerPlayerEnv & { readonly HISTORY?: D1Database },
  keys?: JWTVerifyGetKey,
) {
  if (request.method !== "PUT") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "PUT" } });
  }
  const url = new URL(request.url);
  if (
    request.headers.get("Origin") !== url.origin ||
    request.headers.get("X-Owner-Control") !== "1"
  ) {
    return new Response(null, { status: 403, headers });
  }
  const access = decodeAccess({
    issuer: env.OWNER_ACCESS_ISSUER || env.BANDCAMP_ACCESS_ISSUER,
    audience: env.OWNER_ACCESS_AUDIENCE || env.BANDCAMP_ACCESS_AUDIENCE,
  });
  const database = env.HISTORY;
  if (Option.isNone(access) || !database) {
    return new Response(null, { status: 503, headers });
  }
  const auth = access.value;
  return Effect.gen(function* () {
    yield* requireOwner(request, auth, keys ?? accessKeys(auth.issuer));
    if (Number(request.headers.get("Content-Length")) > 8192) {
      return new Response(null, { status: 413, headers });
    }
    const body = yield* readBody(request);
    const edit = yield* decodeEdit(body).pipe(Effect.mapError(() => new TagInputInvalid()));
    const assignment = edit.tags === null ? null : ownerTags(edit.tags);
    const revision = yield* writeTagOverride(database, {
      ...edit,
      tags: assignment === null ? null : { broad: assignment.broad, sounds: assignment.sounds },
    });
    return Response.json(
      { key: edit.key, assignment, overridden: assignment !== null, revision },
      { headers },
    );
  }).pipe(
    Effect.catchTags({
      AccessDenied: () => Effect.succeed(new Response(null, { status: 401, headers })),
      AccessUnavailable: () => Effect.succeed(new Response(null, { status: 503, headers })),
      TagsConflict: () => Effect.succeed(new Response(null, { status: 409, headers })),
      TagsUnavailable: () => Effect.succeed(new Response(null, { status: 503, headers })),
      TagInputInvalid: () => Effect.succeed(new Response(null, { status: 400, headers })),
      TagBodyTooLarge: () => Effect.succeed(new Response(null, { status: 413, headers })),
    }),
    Effect.runPromise,
  );
}
