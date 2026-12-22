import { Match } from "effect";
import type { LibraryCreditPage } from "../shared/library-credit";
import { BackLink } from "./BackLink";
import { CreditAlbumHeading, CreditAlbumSongs } from "./CreditAlbum";
import { CreditHeading } from "./CreditHeading";
import { CreditHistory } from "./CreditHistory";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import { albumHref } from "./route";
import { Message, Room, date, number } from "./room";
import type { Model } from "./room";
import "./artist.css";
import "./album.css";
import "./credit.css";

type Page = typeof LibraryCreditPage.Type;

const Songs = Room.fragment((h, page: Page, m: typeof Model.Type) =>
  h.section
    .class("artist-collection log-block")
    .attr("aria-label", "Saved songs credited under this name")
    .children(
      h.div.class("divider").attr("data-tone", "5").children(h.h2.children("Saved songs")),
      h.p.children(
        page.savedTotal
          ? `${number(page.savedTotal)} saved ${page.savedTotal === 1 ? "song" : "songs"}`
          : "No saved songs under this exact credit.",
      ),
      page.items.length ? Captions(h, ["Title and artist", "Saved"]) : null,
      h.ol.class("log-list").children(
        ...page.items.map((item, index) => {
          const savedAt = item.savedAt === null ? null : new Date(item.savedAt).toISOString();
          return LogRow(h, {
            id: `credit-song-${index}`,
            key: `${item.url ?? item.title}-${index}`,
            kind: "track",
            title: item.title || "Untitled",
            href: item.url,
            art: null,
            albumRef: item.albumRef,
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
            .disabled(m.creditStatus !== "ready")
            .on("click", Message.MoreCredit())
            .children(m.creditStatus === "loading" ? "Loading…" : "Load more saved songs")
        : null,
    ),
);

const Notice = Room.fragment((h, m: typeof Model.Type) => {
  if (m.creditStatus === "ready") {
    return null;
  }
  return h.div
    .class("listening-notice")
    .attr("role", m.creditStatus === "failed" ? "alert" : "status")
    .children(
      Match.value(m.creditStatus).pipe(
        Match.when("loading", () =>
          h.p.children(m.credit ? "Loading more saved songs…" : "Loading this credit…"),
        ),
        Match.when("unavailable", () => h.p.children("This credit isn’t available.")),
        Match.when("syncing", () =>
          h.p.children("Listening history or the saved library isn’t ready. Try again shortly."),
        ),
        Match.when("failed", () => h.p.children("Couldn’t load this credit.")),
        Match.exhaustive,
      ),
      m.creditStatus !== "loading" && m.creditTarget
        ? h.button.on("click", Message.RetryCredit()).children("Retry")
        : null,
    );
});

const Results = Room.fragment((h, page: Page, m: typeof Model.Type) => {
  if (!page.savedTotal && !page.history.plays) {
    return h.p
      .class("listening-empty")
      .children("No saved songs or timed plays are credited exactly this way.");
  }
  return page.album === null
    ? h.div.children(
        CreditHistory(h, { history: page.history, commaNames: m.creditNames }),
        Songs(h, page, m),
      )
    : CreditAlbumSongs(h, page, m);
});

const Heading = Room.fragment((h, m: typeof Model.Type) => {
  const target = m.creditTarget;
  if (!target) {
    return h.h1.children("Credit");
  }
  return target.album === null
    ? CreditHeading(h, { artist: target.artist, page: m.credit })
    : CreditAlbumHeading(h, {
        target: { artist: target.artist, album: target.album },
        page: m.credit,
        commaNames: m.creditNames,
      });
});

export const CreditView = Room.fragment((h, m: typeof Model.Type) =>
  h.main
    .id("main")
    .attr("tabindex", "-1")
    .class(
      `listening-home library-credit ${m.creditTarget?.album ? "library-album" : "library-artist"}`,
    )
    .children(
      BackLink(h),
      Heading(h, m),
      m.creditTarget
        ? Notice(h, m)
        : h.p.attr("role", "status").children("This credit link is unavailable."),
      m.credit ? Results(h, m.credit, m) : null,
    ),
);
