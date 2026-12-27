import { Option, Schema } from "effect";
import {
  selectPlaylists,
  PublicFilter,
  genreNames,
  genreIds,
} from "../../apps/spotify/src/playlists";
import { terms } from "../../apps/spotify/src/music-taxonomy";
import type { Catalogue } from "../../apps/spotify/src/playlists";
import { canonicalSound, soundId } from "./playlist-enrichment";

const cursorSchema = Schema.Struct({
  offset: Schema.Int,
  revision: Schema.String,
  query: Schema.String,
});
const decodeCursor = Schema.decodeUnknownOption(Schema.fromJsonString(cursorSchema));
export function cataloguePage(
  catalogue: typeof Catalogue.Type,
  params: URLSearchParams,
  includeHidden = false,
) {
  const all = includeHidden
    ? catalogue.playlists
    : catalogue.playlists.filter((p) => !catalogue.hidden?.includes(p.id));
  const limit = Number(params.get("limit") ?? 48);
  if (!Number.isInteger(limit) || limit < 1 || limit > 72) {
    return { status: 400, data: null };
  }
  const owner = params.get("owner") ?? "all";
  if (owner !== "all" && owner !== "mine" && owner !== "followed") {
    return { status: 400, data: null };
  }
  const filter = PublicFilter.make({
    q: (params.get("q") ?? "").slice(0, 120),
    genre: params.get("genre") ?? "",
    mood: params.get("mood") ?? "",
    owner,
    limit,
  });
  const query = JSON.stringify([filter.q, filter.genre, filter.mood, owner, limit]);
  const revision = `${catalogue.capturedAt}:${catalogue.revision ?? 0}:${catalogue.enrichmentVersion ?? ""}:${catalogue.tagRevision ?? ""}`;
  let offset = 0;
  const cursor = params.get("cursor");
  if (cursor) {
    if (cursor.length > 2048) {
      return { status: 400, data: null };
    }
    try {
      const decoded = decodeCursor(
        new TextDecoder().decode(Uint8Array.from(atob(cursor), (c) => c.charCodeAt(0))),
      );
      if (Option.isNone(decoded) || decoded.value.offset < 0) {
        return { status: 400, data: null };
      }
      if (decoded.value.revision !== revision || decoded.value.query !== query) {
        return { status: 409, data: null };
      }
      offset = decoded.value.offset;
    } catch {
      return { status: 400, data: null };
    }
  }
  const items = selectPlaylists(all, filter);
  if (offset > items.length) {
    return { status: 400, data: null };
  }
  const playlists = items.slice(offset, offset + limit);
  const visible = all.filter((p) => !catalogue.hidden?.includes(p.id));
  const featured =
    visible.find((p) => p.id === "5vhNkJdvdPCs7GhLZDJ7R5") ??
    visible.find((p) => p.own && p.tracks > 0) ??
    null;
  const next = offset + playlists.length;
  const nextCursor =
    next < items.length
      ? btoa(
          String.fromCharCode(
            ...new TextEncoder().encode(JSON.stringify({ offset: next, revision, query })),
          ),
        )
      : null;
  const count = (axis: "genre" | "mood") => {
    const counts: Record<string, number> = {};
    for (const p of all) {
      const keys = new Set<string>();
      if (axis === "genre") {
        for (const id of genreIds(p)) {
          keys.add(id);
        }
      } else if (p.mood) {
        keys.add(p.mood);
      }
      if (keys.size === 0) {
        keys.add("untagged");
      }
      for (const key of keys) {
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  };
  const genreLabels: Record<string, string> = {};
  for (const [id, label] of Object.entries(genreNames)) {
    if (id !== "hiphop") {
      genreLabels[id] = label;
    }
  }
  for (const term of terms) {
    if (term.facet === "sound") {
      genreLabels[term.id] = term.label;
    }
  }
  for (const playlist of all) {
    for (const sound of playlist.sounds ?? []) {
      genreLabels[sound.id] = sound.label;
    }
    for (const label of [
      ...(playlist.tags?.assignment?.broad ?? []),
      ...(playlist.tags?.assignment?.sounds ?? []),
    ]) {
      genreLabels[canonicalSound(label)?.id ?? soundId(label)] = label;
    }
  }
  return {
    status: 200,
    data: {
      capturedAt: catalogue.capturedAt,
      model: catalogue.model,
      revision: catalogue.revision ?? 0,
      playlists,
      total: all.length,
      matched: items.length,
      nextCursor,
      genres: count("genre"),
      genreLabels,
      attribution: catalogue.attribution,
      license: catalogue.license,
      enrichmentVersion: catalogue.enrichmentVersion,
      moods: count("mood"),
      editable: false,
      dirty: false,
      featured,
    },
  };
}
