import { Match } from "effect";
import type { LibraryArtistPage } from "../shared/library-artist";
import { BackLink } from "./BackLink";
import { ArtistAlbums, ArtistCollaborators } from "./ArtistCollections";
import { libraryAlbumArtwork } from "./library-artwork";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import { albumHref } from "./route";
import { Message, Room, date, number } from "./room";
import type { Model } from "./room";
import "./artist.css";
import "./album.css";

type Page = typeof LibraryArtistPage.Type;

const Heading = Room.fragment((h, page: Page) =>
  h.div
    .class("artist-heading")
    .children(
      h.div.class("view-heading").children(h.h1.children(page.name)),
      h.p.children("Saved Spotify library"),
      h.p.children(
        `${number(page.totalSongs)} confirmed saved ${page.totalSongs === 1 ? "song" : "songs"} · ${number(page.albums.length)} saved album ${page.albums.length === 1 ? "edition" : "editions"}`,
      ),
      h.p
        .class("view-note")
        .children("Only saved songs with confirmed artist credits are included."),
      h.a
        .class("button")
        .attr("href", page.url)
        .attr("target", "_blank")
        .attr("rel", "noreferrer")
        .children("Open in Spotify"),
    ),
);

const Songs = Room.fragment((h, page: Page, m: typeof Model.Type) =>
  h.section
    .class("artist-collection log-block")
    .attr("aria-label", "Confirmed saved songs")
    .children(
      h.div.class("divider").attr("data-tone", "5").children(h.h2.children("Saved songs")),
      Captions(h, ["Title and artist", "Saved"]),
      h.ol.class("log-list").children(
        ...page.items.map((item, index) => {
          const savedAt = item.savedAt === null ? null : new Date(item.savedAt).toISOString();
          return LogRow(h, {
            id: `artist-song-${index}`,
            key: `${item.url ?? item.title}-${index}`,
            kind: "track",
            title: item.title || "Untitled",
            href: item.url,
            art: libraryAlbumArtwork(item.albumRef, m.saved, m.album),
            credit: item.artist,
            artistRefs: item.artistRefs,
            commaNames: m.creditNames,
            release: item.album,
            releaseHref: albumHref(item.albumRef),
            source: null,
            time: savedAt
              ? { kind: "saved", iso: savedAt, text: date(savedAt) }
              : { kind: "unknown", reason: "Save date not provided" },
            lead: null,
            plays: null,
          });
        }),
      ),
      page.nextOffset !== null
        ? h.button
            .class("more-listening")
            .disabled(m.artistStatus !== "ready")
            .on("click", Message.MoreArtist())
            .children(m.artistStatus === "loading" ? "Loading…" : "Load more saved songs")
        : null,
    ),
);

const Notice = Room.fragment((h, m: typeof Model.Type) => {
  if (m.artistStatus === "ready") {
    return null;
  }
  return h.div
    .class("listening-notice")
    .attr("role", m.artistStatus === "failed" ? "alert" : "status")
    .children(
      Match.value(m.artistStatus).pipe(
        Match.when("loading", () =>
          h.p.children(m.artist ? "Loading more saved songs…" : "Loading artist…"),
        ),
        Match.when("unavailable", () =>
          h.p.children("No available saved songs with confirmed credits for this artist."),
        ),
        Match.when("syncing", () =>
          h.p.children("The saved library or artist credit index isn’t ready. Try again shortly."),
        ),
        Match.when("failed", () => h.p.children("Couldn’t load this artist’s saved songs.")),
        Match.exhaustive,
      ),
      m.artistStatus !== "loading" && m.artistTarget
        ? h.button.on("click", Message.RetryArtist()).children("Retry")
        : null,
    );
});

export const ArtistView = Room.fragment((h, m: typeof Model.Type) =>
  h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home library-artist")
    .children(
      BackLink(h),
      m.artist ? Heading(h, m.artist) : h.h1.children("Artist"),
      m.artistTarget
        ? Notice(h, m)
        : h.p.attr("role", "status").children("This artist link is unavailable."),
      m.artist ? ArtistAlbums(h, m.artist, m) : null,
      m.artist ? Songs(h, m.artist, m) : null,
      m.artist ? ArtistCollaborators(h, m.artist) : null,
    ),
);
