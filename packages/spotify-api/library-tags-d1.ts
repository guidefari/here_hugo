import type { D1Database } from "@cloudflare/workers-types";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { libraryTagOverrides } from "./history-schema";
import { TagSet } from "./library-tags";
import type { TagEdit } from "./library-tags";

export class TagsUnavailable extends Schema.TaggedError<TagsUnavailable>()("TagsUnavailable", {}) {}
export class TagsConflict extends Schema.TaggedError<TagsConflict>()("TagsConflict", {}) {}
export interface TagOverride {
  readonly tags: TagSet | null;
  readonly revision: number;
}
const parseTags = Schema.decodeUnknownSync(Schema.fromJsonString(TagSet));

export const readTagOverrides = Effect.fn("LibraryTags.readOverrides")(function* (
  binding: D1Database,
  keys: ReadonlyArray<string>,
) {
  if (!keys.length) {
    return new Map<string, TagOverride>();
  }
  return yield* Effect.tryPromise({
    try: async () => {
      const rows = await drizzle(binding)
        .select()
        .from(libraryTagOverrides)
        .where(
          sql`${libraryTagOverrides.subjectKey} in (select value from json_each(${JSON.stringify([...new Set(keys)])}))`,
        );
      return new Map(
        rows.map((row) => [
          row.subjectKey,
          { revision: row.revision, tags: row.tags === null ? null : parseTags(row.tags) },
        ]),
      );
    },
    catch: () => new TagsUnavailable(),
  });
});

export const writeTagOverride = Effect.fn("LibraryTags.writeOverride")(function* (
  binding: D1Database,
  edit: TagEdit,
) {
  const rows = yield* Effect.tryPromise({
    try: () => {
      const db = drizzle(binding);
      const values = { tags: edit.tags === null ? null : JSON.stringify(edit.tags) };
      if (edit.revision > 0) {
        return db
          .update(libraryTagOverrides)
          .set({ ...values, revision: sql`${libraryTagOverrides.revision} + 1` })
          .where(
            and(
              eq(libraryTagOverrides.subjectKey, edit.key),
              eq(libraryTagOverrides.revision, edit.revision),
            ),
          )
          .returning({ revision: libraryTagOverrides.revision });
      }
      return db
        .insert(libraryTagOverrides)
        .values({
          subjectKey: edit.key,
          ...values,
          revision: 1,
        })
        .onConflictDoNothing({
          target: libraryTagOverrides.subjectKey,
        })
        .returning({ revision: libraryTagOverrides.revision });
    },
    catch: () => new TagsUnavailable(),
  });
  const saved = rows[0];
  if (!saved) {
    return yield* new TagsConflict();
  }
  return saved.revision;
});
