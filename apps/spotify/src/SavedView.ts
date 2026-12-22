import { Option, Schema } from "effect";
import {
  isSpotifyPlaylists,
  LibraryKind,
  LibraryService,
  savedSearchLimit,
  savedTrackUri,
} from "../../../packages/spotify-api/saved-library";
import type { SavedFilter } from "../../../packages/spotify-api/saved-library";
import { albumRefOf } from "./cover-url";
import { safeLink } from "./data";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import type { LogRowInput } from "./LogRow";
import { appleArtwork } from "../shared/reminder-artwork";
import { artFor } from "./listening-art";
import { albumHref } from "./route";
import { albumCreditHref, artistCreditHref, namesFor } from "./credit-links";
import { Message, Room, date, number } from "./room";
import type { Model } from "./room";

const services = {
  spotify: "Spotify",
  tidal: "TIDAL",
  apple_music: "Apple Music",
  bandcamp: "Bandcamp",
};
const kinds = { track: "Tracks", album: "Albums", artist: "Artists", playlist: "Playlists" };
const decodeService = Schema.decodeUnknownOption(LibraryService);
const decodeKind = Schema.decodeUnknownOption(LibraryKind);

function savedTitleHref(
  item: NonNullable<typeof Model.Type.saved>["items"][number],
  kind: typeof LibraryKind.Type,
) {
  if (kind === "artist") {
    return artistCreditHref(item.title);
  }
  return kind === "album" ? albumCreditHref(item.artist, item.title) : null;
}

function savedRow(
  item: NonNullable<typeof Model.Type.saved>["items"][number],
  index: number,
  m: typeof Model.Type,
): LogRowInput {
  const page = m.saved;
  const filter = m.savedFilter;
  const link = safeLink(item.url);
  const releaseHref =
    filter.kind === "track" && filter.service === "spotify" ? albumHref(item.albumRef) : null;
  const savedAt = item.savedAt === null ? null : new Date(item.savedAt).toISOString();
  return {
    id: `saved-${index}`,
    key: String(index),
    kind: filter.kind,
    title: item.title || "Untitled",
    href: link,
    titleHref: savedTitleHref(item, filter.kind),
    art:
      appleArtwork(page?.artwork[item.url ?? ""]) ??
      artFor(page?.artwork ?? {}, savedTrackUri(item.url) ?? item.url),
    albumRef: filter.service === "spotify" ? (item.albumRef ?? albumRefOf(item.url)) : null,
    credit: item.artist && item.artist !== item.title ? item.artist : "",
    artistRefs:
      filter.kind === "track" && filter.service === "spotify" ? item.artistRefs : undefined,
    commaNames: namesFor(filter.service === "spotify", m.creditNames),
    release: item.album && (item.album !== item.title || releaseHref) ? item.album : "",
    releaseHref:
      releaseHref ??
      (filter.kind === "track" && item.album !== item.title
        ? albumCreditHref(item.artist, item.album)
        : null),
    source: null,
    time: savedAt
      ? { kind: "saved", iso: savedAt, text: date(savedAt) }
      : { kind: "unknown", reason: "Save date not provided" },
    lead: null,
    plays: null,
    reminderUrl: filter.service === "spotify" || filter.service === "apple_music" ? link : null,
  };
}

export const SavedView = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.saved;
  const filter = m.savedFilter;
  const playlists = isSpotifyPlaylists(filter);
  const searchLabel =
    filter.kind === "track"
      ? "Search title, artist or album"
      : `Search saved ${kinds[filter.kind].toLowerCase()}`;
  const change = (next: Partial<typeof SavedFilter.Type>) =>
    Message.ChangedSavedFilter({ filter: { ...filter, ...next } });
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home")
    .children(
      h.div
        .class("view-heading")
        .children(
          h.h1.children("Saved"),
          page && !playlists
            ? h.p.children(
                `${number(page.items.length)} loaded${page.nextCursor ? ", more available" : ""}`,
              )
            : null,
        ),
      h.div
        .class("playlist-search-row saved-search")
        .attr("role", "search")
        .children(
          h.select
            .attr("aria-label", "Music service")
            .value(filter.service)
            .on("change", ({ value }) =>
              change({ service: Option.getOrElse(decodeService(value), () => filter.service) }),
            )
            .children(
              ...Object.entries(services).map(([value, label]) =>
                h.option.key(value).attr("value", value).children(label),
              ),
            ),
          h.select
            .attr("aria-label", "Library collection")
            .value(filter.kind)
            .on("change", ({ value }) =>
              change({ kind: Option.getOrElse(decodeKind(value), () => filter.kind) }),
            )
            .children(
              ...Object.entries(kinds).map(([value, label]) =>
                h.option.key(value).attr("value", value).children(label),
              ),
            ),
          playlists
            ? null
            : h.input
                .attr("type", "search")
                .attr("maxlength", String(savedSearchLimit))
                .attr("aria-label", searchLabel)
                .attr("placeholder", `${searchLabel}…`)
                .value(filter.q)
                .on("input", ({ value }) => change({ q: value })),
        ),
      h.p
        .class("view-note")
        .children("Saved music by service. This is the library, not listening history."),
      playlists
        ? h.p
            .class("listening-empty")
            .children(
              h.a
                .class("saved-playlists-link")
                .attr("href", "#/playlists")
                .children("Browse Spotify playlists"),
            )
        : null,
      m.savedError
        ? h.div
            .class("listening-notice")
            .attr("role", "alert")
            .children(
              h.p.children(page ? "More results couldn’t load." : "Saved items couldn’t load."),
              h.button.on("click", Message.RetrySaved()).children("Retry"),
            )
        : null,
      m.savedLoading && !page
        ? h.p.class("listening-loading").attr("role", "status").children("Loading saved items…")
        : null,
      page?.items.length === 0
        ? h.p
            .class("listening-empty")
            .attr("role", "status")
            .children(
              filter.q.trim()
                ? "No saved items match your search."
                : `No ${kinds[filter.kind].toLowerCase()} in this collection.`,
            )
        : null,
      page && page.items.length > 0
        ? h.section
            .class("log-block")
            .attr("aria-label", `Saved ${kinds[filter.kind].toLowerCase()}`)
            .children(
              Captions(h, ["Title and artist", "Saved"]),
              h.ol
                .class("log-list")
                .children(...page.items.map((item, index) => LogRow(h, savedRow(item, index, m)))),
              page.nextCursor
                ? h.button
                    .class("more-listening")
                    .attr("data-auto-load", "true")
                    .disabled(m.savedLoading || m.savedError)
                    .on("click", Message.MoreSaved())
                    .children(m.savedLoading ? "Loading…" : "Load more")
                : null,
            )
        : null,
    );
});
