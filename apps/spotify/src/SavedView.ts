import { Option, Schema } from "effect";
import {
  isSpotifyPlaylists,
  LibraryKind,
  LibraryService,
  savedSearchLimit,
  savedTrackUri,
} from "../../../packages/spotify-api/saved-library";
import type { SavedFilter } from "../../../packages/spotify-api/saved-library";
import { count } from "./counts";
import { albumRefOf, pickArt } from "./cover-url";
import { remindersEnabled, safeLink } from "./data";
import { ArtistCredit } from "./ArtistCredit";
import { CoverTile, TileGrid } from "./CoverTile";
import { ReminderAction } from "./ReminderAction";
import { OpenLink } from "./RowActions";
import { LogRow } from "./LogRow";
import type { LogRowInput } from "./LogRow";
import { appleArtwork } from "../shared/reminder-artwork";
import { artFor } from "./listening-art";
import { albumHref } from "./route";
import { albumCreditHref, artistCreditHref, namesFor } from "./credit-links";
import { Notice, ShowMore } from "./Notice";
import { ownerPlayback } from "./OwnerPlayerControls";
import { PageHeader } from "./PageHeader";
import { savedTime } from "./saved-row";
import { Divider } from "./PageSection";
import { date, Message, Room } from "./room";
import type { Model } from "./room";
import { LibraryTags, TagAttribution } from "./LibraryTags";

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
    time: savedTime(item.savedAt),
    lead: null,
    plays: null,
    reminderUrl: filter.service === "spotify" || filter.service === "apple_music" ? link : null,
    libraryTags: item.tags,
    tagOwner: m.ownerMode,
    tagEditor: m.tagEditor,
  };
}

const SavedTiles = Room.fragment((h, m: typeof Model.Type) => {
  const playback = ownerPlayback(m);
  return TileGrid(
    h,
    (m.saved?.items ?? []).map((item, index) => {
      const row = savedRow(item, index, m);
      const link = safeLink(row.href);
      const internal = row.titleHref;
      return CoverTile(h, {
        key: row.key,
        title: row.title,
        href: internal ?? link,
        external: !internal,
        art: pickArt(row.art, row.albumRef, link),
        credit:
          row.credit && row.kind !== "playlist"
            ? ArtistCredit(h, row.credit, row.artistRefs, row.commaNames)
            : row.credit || null,
        meta: item.savedAt === null ? null : date(new Date(item.savedAt).toISOString()),
        playback,
        playUrl: link,
        extra: [
          internal && link ? OpenLink(h, { title: row.title, href: link }) : null,
          item.tags
            ? LibraryTags(h, {
                state: item.tags,
                scope: row.id,
                owner: m.ownerMode,
                editor: m.tagEditor ?? null,
              })
            : null,
          remindersEnabled && row.reminderUrl
            ? ReminderAction(h, { kind: row.kind, title: row.title, url: row.reminderUrl }, true)
            : null,
        ],
      });
    }),
  );
});

const dayTones = ["1", "2", "3", "4"];

const SavedRows = Room.fragment((h, m: typeof Model.Type) => {
  const items = m.saved?.items ?? [];
  const dated =
    items.length > 0 && !m.savedFilter.q.trim() && items.every((i) => i.savedAt !== null);
  const playback = ownerPlayback(m);
  let day = "";
  let days = 0;
  return h.ol.class("log-list").children(
    ...items.flatMap((item, index) => {
      const row = savedRow(item, index, m);
      if (!dated || item.savedAt === null) {
        return [LogRow(h, row, playback)];
      }
      const label = date(new Date(item.savedAt).toISOString());
      const drawn = LogRow(h, { ...row, time: null }, playback);
      if (label === day) {
        return [drawn];
      }
      day = label;
      days += 1;
      return [
        h.li
          .class("log-day")
          .key(`day-${index}`)
          .children(
            Divider(h, {
              label: `Saved ${label}`,
              note: null,
              tone: dayTones[(days - 1) % dayTones.length] ?? "1",
            }),
          ),
        drawn,
      ];
    }),
  );
});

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
      PageHeader(h, {
        title: "Saved",
        meta:
          page?.total !== undefined && !playlists
            ? count(page.total, filter.q.trim() ? "match" : "track")
            : null,
      }),
      h.div
        .class("saved-search")
        .attr("role", "search")
        .children(
          h.div
            .class("segmented")
            .attr("role", "group")
            .attr("aria-label", "Music service")
            .children(
              ...Object.entries(services).map(([value, label]) =>
                h.button
                  .key(value)
                  .attr("type", "button")
                  .attr("aria-pressed", filter.service === value ? "true" : "false")
                  .on(
                    "click",
                    change({
                      service: Option.getOrElse(decodeService(value), () => filter.service),
                    }),
                  )
                  .children(label),
              ),
            ),
          h.div
            .class("segmented")
            .attr("role", "group")
            .attr("aria-label", "Library collection")
            .children(
              ...Object.entries(kinds).map(([value, label]) =>
                h.button
                  .key(value)
                  .attr("type", "button")
                  .attr("aria-pressed", filter.kind === value ? "true" : "false")
                  .on(
                    "click",
                    change({ kind: Option.getOrElse(decodeKind(value), () => filter.kind) }),
                  )
                  .children(label),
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
        ? h.div
            .class("notice")
            .children(
              h.a.class("button").attr("href", "#/playlists").children("Browse Spotify playlists"),
            )
        : null,
      m.savedError
        ? Notice(h, {
            state: "failed",
            text: page?.nextCursor ? "More results couldn’t load." : "Saved items couldn’t load.",
            retry: Message.RetrySaved(),
          })
        : null,
      page?.tagStatus === "unavailable"
        ? h.p
            .class("notice")
            .attr("role", "status")
            .children("Music tags are temporarily unavailable. Your saved items are still here.")
        : null,
      m.savedLoading && !page
        ? Notice(h, { state: "loading", text: "Loading saved items…" })
        : null,
      page?.items.length === 0 && !m.savedLoading && !m.savedError
        ? Notice(h, {
            state: "empty",
            text: filter.q.trim()
              ? "No saved items match your search."
              : `No ${kinds[filter.kind].toLowerCase()} in this collection.`,
          })
        : null,
      page && page.items.length > 0
        ? h.section
            .class("log-block")
            .attr("aria-label", `Saved ${kinds[filter.kind].toLowerCase()}`)
            .attr("aria-busy", m.savedLoading ? "true" : "false")
            .children(
              filter.kind === "track" ? SavedRows(h, m) : SavedTiles(h, m),
              page.nextCursor
                ? ShowMore(h, {
                    label: "Load more",
                    loading: m.savedLoading,
                    disabled: m.savedLoading || m.savedError,
                    auto: true,
                    send: Message.MoreSaved(),
                  })
                : null,
            )
        : null,
      page?.tagStatus === "ready" ? TagAttribution(h) : null,
    );
});
