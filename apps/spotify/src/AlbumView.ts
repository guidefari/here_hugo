import { Match } from "effect";
import type { LibraryAlbumPage } from "../shared/library-album";
import { reminderArtwork } from "../shared/reminder-artwork";
import { AlbumHeading } from "./AlbumHeading";
import { pickArt } from "./cover-url";
import { BackLink } from "./BackLink";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import { Message, Room, date, number } from "./room";
import type { Model } from "./room";

type Page = typeof LibraryAlbumPage.Type;

type SongsInput = { page: Page; image: string | null; commaNames: ReadonlyArray<string> };

const Heading = Room.fragment((h, { page, image, commaNames }: SongsInput) =>
  AlbumHeading(h, {
    title: page.title,
    art: image,
    credits: {
      label: "Saved song credits",
      names: page.credits,
      refs: page.artistRefs,
      commaNames,
    },
    summary: `${number(page.total)} saved ${page.total === 1 ? "song" : "songs"} from this edition`,
    note: "Only songs saved in your library, not the full album tracklist.",
    openUrl: page.url,
  }),
);

const Songs = Room.fragment((h, { page, image, commaNames }: SongsInput) =>
  h.section
    .class("log-block")
    .attr("aria-label", "Saved songs from this edition")
    .children(
      Captions(h, ["Title and artist", "Saved"]),
      h.ol.class("log-list").children(
        ...page.items.map((item, index) => {
          const savedAt = item.savedAt === null ? null : new Date(item.savedAt).toISOString();
          return LogRow(h, {
            id: `album-song-${index}`,
            key: `${item.url ?? item.title}-${index}`,
            kind: "track",
            title: item.title || "Untitled",
            href: item.url,
            art: image,
            credit: item.artist,
            artistRefs: item.artistRefs,
            commaNames,
            release: "",
            source: null,
            time: savedAt
              ? { kind: "saved", iso: savedAt, text: date(savedAt) }
              : { kind: "unknown", reason: "Save date not provided" },
            lead: null,
            plays: null,
          });
        }),
      ),
    ),
);

const Notice = Room.fragment((h, m: typeof Model.Type) => {
  const status = m.albumStatus;
  if (status === "ready") {
    return null;
  }
  return h.div
    .class("listening-notice")
    .attr("role", status === "failed" ? "alert" : "status")
    .children(
      Match.value(status).pipe(
        Match.when("loading", () =>
          h.p.children(m.album ? "Loading more saved songs…" : "Loading album…"),
        ),
        Match.when("unavailable", () => h.p.children("This edition has no available saved songs.")),
        Match.when("syncing", () =>
          h.p.children("The saved library cache isn’t ready. Try again shortly."),
        ),
        Match.when("failed", () => h.p.children("Couldn’t load saved songs from this edition.")),
        Match.exhaustive,
      ),
      status !== "loading" && m.albumTarget
        ? h.button.on("click", Message.RetryAlbum()).children("Retry")
        : null,
    );
});

export const AlbumView = Room.fragment((h, m: typeof Model.Type) => {
  const image = m.album ? pickArt(reminderArtwork(m.album.image), m.album, null) : null;
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home library-album")
    .children(
      BackLink(h),
      m.album
        ? Heading(h, { page: m.album, image, commaNames: m.creditNames })
        : h.h1.children("Album"),
      !m.albumTarget
        ? h.p.attr("role", "status").children("This album link is unavailable.")
        : Notice(h, m),
      m.album ? Songs(h, { page: m.album, image, commaNames: m.creditNames }) : null,
      m.album && m.album.nextOffset !== null
        ? h.button
            .class("more-listening")
            .disabled(m.albumStatus !== "ready")
            .on("click", Message.MoreAlbum())
            .children(m.albumStatus === "loading" ? "Loading…" : "Load more saved songs")
        : null,
    );
});
