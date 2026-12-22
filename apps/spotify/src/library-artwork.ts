import { savedTrackUri } from "../../../packages/spotify-api/saved-library";
import type { LibraryAlbumRef, SavedPage } from "../../../packages/spotify-api/saved-library";
import type { LibraryAlbumPage } from "../shared/library-album";
import { reminderArtwork } from "../shared/reminder-artwork";
import { artFor } from "./listening-art";

export function libraryAlbumArtwork(
  ref: typeof LibraryAlbumRef.Type | null | undefined,
  saved: typeof SavedPage.Type | null,
  loadedAlbum: typeof LibraryAlbumPage.Type | null = null,
) {
  if (!ref) {
    return null;
  }
  if (loadedAlbum?.service === ref.service && loadedAlbum.id === ref.id) {
    const image = reminderArtwork(loadedAlbum.image);
    if (image) {
      return image;
    }
  }
  for (const item of saved?.items ?? []) {
    if (item.albumRef?.service !== ref.service || item.albumRef.id !== ref.id) {
      continue;
    }
    const image = reminderArtwork(
      artFor(saved?.artwork ?? {}, savedTrackUri(item.url)) ??
        artFor(saved?.artwork ?? {}, item.url),
    );
    if (image) {
      return image;
    }
  }
  return null;
}
