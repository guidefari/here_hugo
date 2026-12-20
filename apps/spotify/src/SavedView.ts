import { Option, Schema } from "effect";
import {
  isSpotifyPlaylists,
  LibraryKind,
  LibraryService,
  savedSearchLimit,
  savedTrackUri,
} from "../../../packages/spotify-api/saved-library";
import type { SavedFilter } from "../../../packages/spotify-api/saved-library";
import { safeLink, remindersEnabled } from "./data";
import { ReminderAction } from "./ReminderAction";
import { RecordingLink } from "./ListeningParts";
import { appleArtwork } from "../shared/reminder-artwork";
import { artFor } from "./listening-art";
import { Cover, Message, Room, date } from "./room";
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
  return h.main.class("listening-home").children(
    h.div.class("view-heading").children(h.h1.children("Saved")),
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
          .class("listening-recent")
          .attr("aria-label", `Saved ${kinds[filter.kind].toLowerCase()}`)
          .children(
            h.ol.class("recent-list").children(
              ...page.items.map((item, index) => {
                const title = h.strong.children(item.title || "Untitled");
                const link = safeLink(item.url);
                const savedAt = item.savedAt === null ? null : new Date(item.savedAt).toISOString();
                return h.li.key(String(index)).children(
                  Cover(
                    h,
                    appleArtwork(page.artwork[item.url ?? ""]) ??
                      artFor(page.artwork, savedTrackUri(item.url) ?? item.url),
                    item.album || item.title,
                  ),
                  h.div
                    .class("play-info")
                    .children(
                      link
                        ? h.a
                            .attr("href", link)
                            .attr("target", "_blank")
                            .attr("rel", "noreferrer")
                            .children(title)
                        : title,
                      item.artist && item.artist !== item.title
                        ? h.span.children(item.artist)
                        : null,
                      item.album && item.album !== item.title
                        ? h.span.class("play-album").children(item.album)
                        : null,
                      filter.kind === "track" ? RecordingLink(h, link, item.title) : null,
                    ),
                  savedAt
                    ? h.time
                        .attr("datetime", savedAt)
                        .attr("aria-label", `Saved ${date(savedAt)}`)
                        .children(date(savedAt))
                    : null,
                  remindersEnabled
                    ? ReminderAction(h, {
                        kind: filter.kind,
                        title: item.title,
                        url:
                          filter.service === "spotify" || filter.service === "apple_music"
                            ? link
                            : null,
                      })
                    : null,
                );
              }),
            ),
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
