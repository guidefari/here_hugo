import { Schema } from "effect";
import { ArtistCreditIndex } from "../../../packages/spotify-api/artist-credits";
import { LikedSnapshot } from "../../../packages/spotify-api/liked-metadata";
import { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { SavedAlbumsSnapshot } from "../../../packages/spotify-api/saved-albums";
import { Snapshot } from "./apple-snapshot";
import { memoizeByRaw } from "./hot-cache";

export const parseLikedSnapshot = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot)),
);

export const parseSavedAlbumsSnapshot = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(SavedAlbumsSnapshot)),
);

export const parseArtistCredits = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(ArtistCreditIndex)),
);

export const parseHidden = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(ListeningVisibility)),
);

const decodeAppleSnapshot = Schema.decodeUnknownSync(Schema.fromJsonString(Snapshot));
const appleCache = new Map<string, { raw: string; value: typeof Snapshot.Type }>();

export function parseAppleSnapshot(kind: string, raw: string): typeof Snapshot.Type {
  const cached = appleCache.get(kind);
  if (cached && cached.raw === raw) {
    return cached.value;
  }
  const value = decodeAppleSnapshot(raw);
  appleCache.set(kind, { raw, value });
  return value;
}
