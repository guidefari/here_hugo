import { Effect, Schema } from "effect";
import type { D1Database } from "@cloudflare/workers-types";
import {
  emptyTagSnapshot,
  libraryTagsKey,
  ownerTags,
  resolveTags,
  tagTarget,
  TagSnapshot,
} from "../../../packages/spotify-api/library-tags";
import type { TagState } from "../../../packages/spotify-api/library-tags";
import { readTagOverrides, TagsUnavailable } from "../../../packages/spotify-api/library-tags-d1";
import type {
  LibraryItem,
  SavedFilter,
  SavedPage,
} from "../../../packages/spotify-api/saved-library";
import type { Store } from "./poll";
import { memoizeByRaw } from "./hot-cache";

const parseSnapshot = memoizeByRaw(Schema.decodeUnknownSync(Schema.fromJsonString(TagSnapshot)));
export const readTagSnapshot = Effect.fn("LibraryTags.readSnapshot")(function* (current: Store) {
  return yield* Effect.tryPromise({
    try: async () => {
      const raw = await current.get(libraryTagsKey);
      return raw === null ? emptyTagSnapshot : parseSnapshot(raw);
    },
    catch: () => new TagsUnavailable(),
  });
});

export const tagLibraryItems = Effect.fn("LibraryTags.decorate")(function* (
  items: ReadonlyArray<typeof LibraryItem.Type>,
  filter: Pick<typeof SavedFilter.Type, "service" | "kind">,
  current: Store,
  database: D1Database,
) {
  const snapshot = yield* readTagSnapshot(current);
  const keys = items.map((item) => tagTarget(item, filter.service, filter.kind));
  const overrides = yield* readTagOverrides(database, keys);
  return items.map((item, index) => {
    const key = keys[index] ?? tagTarget(item, filter.service, filter.kind);
    const override = overrides.get(key);
    const tags: TagState = {
      key,
      assignment: override?.tags
        ? ownerTags(override.tags)
        : resolveTags(item, filter.kind, snapshot),
      overridden: override?.tags !== undefined && override.tags !== null,
      revision: override?.revision ?? 0,
    };
    return { ...item, tags };
  });
});

export const tagSavedPage = Effect.fn("LibraryTags.savedPage")(function* (
  page: typeof SavedPage.Type,
  filter: typeof SavedFilter.Type,
  current: Store,
  database: D1Database,
) {
  const items = yield* tagLibraryItems(page.items, filter, current, database);
  return { ...page, items };
});
