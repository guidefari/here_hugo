import { Command } from "@effect/ui";
import { Effect } from "effect";
import { broadcast, safeLink } from "./data";
import {
  Room,
  Message,
  LoadNow,
  LoadListening,
  LoadArchive,
  LoadPage,
  LoadCatalogue,
  EditCatalogue,
  Clock,
  initial,
  Cover,
  Icon,
  number,
} from "./room";
import type { Model } from "./room";
import { Shelf } from "./Shelf";
import { featured, PublicShelf } from "./PublicShelf";
import { publicInitial } from "./playlists";
import { icons } from "./icons";
import { ListeningDashboard } from "./ListeningDashboard";
import { Playback } from "./Playback";

const ShowRecord = Command.make("room/ShowRecord", { args: {} }, () =>
  Effect.sync(() => {
    window.scrollTo({
      top: 0,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }),
);

const Stats = Room.fragment((h, m: typeof Model.Type) => {
  const a = m.archive;
  if (!a) {
    return h.div();
  }
  return h.section.class("stats").children(
    h.h2.children(Icon(h, icons.stats), "Listening history"),
    h.p.children(
      `${number(a.events)} Spotify events, including skips, across ${number(a.tracks)} tracks. ${number(a.hours)} hours listened.`,
    ),
    h.p.children(
      a.scrobbles === null
        ? "Last.fm import pending."
        : `${number(a.scrobbles)} Last.fm scrobbles, counted separately.`,
    ),
    ...a.years.map((y) =>
      h.button
        .on("click", Message.ChangedFilter({ filter: { ...initial, year: String(y.year) } }))
        .children(
          h.strong.children(String(y.year)),
          h.span.children(
            h.span.style({
              width: `${(100 * y.hours) / Math.max(1, ...a.years.map((v) => v.hours))}%`,
            }),
          ),
          `${number(y.hours)} hrs`,
        ),
    ),
    a.library
      ? h.p.children(
          `${number(a.library.matched)} of ${number(a.library.saved)} saved Spotify tracks appear in your history. ${number(a.library.playlists)} playlists hold ${number(a.library.entries)} entries.`,
        )
      : null,
    a.overlap
      ? h.p.children(
          `Spotify, Apple Music and TIDAL: ${number(a.overlap.entries)} saves across ${number(a.overlap.groups)} recording groups. ${number(a.overlap.shared)} appear on multiple services, including ${number(a.overlap.allThree)} on all three.`,
        )
      : null,
  );
});
const Broadcast = Room.fragment((h, m: typeof Model.Type) => {
  const track = m.now?.track;
  const loading = m.checking && !m.now;
  const failed = !loading && (!m.now || m.now.state === "disconnected");
  const pick = m.now?.state === "idle" ? featured(m.catalogue) : undefined;
  let title = track?.title ?? pick?.title ?? "Off air";
  let detail = track?.album ?? (pick ? "For deep work" : "Nothing playing right now.");
  if (loading) {
    title = "Tuning in…";
    detail = "Checking what’s playing on Spotify.";
  } else if (failed) {
    title = "Can’t connect";
    detail = "Playback is unavailable. Retrying in 30 seconds.";
  }
  const link = safeLink(track?.url ?? pick?.url ?? null);
  const artwork = track?.artwork ?? pick?.artwork;
  return h.main.class("feature").children(
    artwork ? h.img.class("wash").attr("src", artwork).attr("alt", "") : null,
    h.div.class("feature-inner").children(
      h.div
        .class("pressing")
        .children(h.div.class("disc"), Cover(h, artwork ?? "/icon-512.png", title, true)),
      h.div
        .class("notes")
        .attr("aria-live", "polite")
        .children(
          h.h1
            .class(title.length > 24 ? "long" : "")
            .attr("title", title)
            .children(title),
          h.span
            .class("artist")
            .children(track?.artist ?? (pick ? "Featured playlist" : "Guidefari’s listening room")),
          h.p.class("album").children(detail),
          h.p.class("metadata").children(pick ? "Curated by Guidefari" : "Updates automatically"),
          h.div
            .class("actions")
            .children(
              link
                ? h.a
                    .class("open")
                    .attr("href", link)
                    .attr("target", "_blank")
                    .attr("rel", "noreferrer")
                    .children("Open in Spotify", Icon(h, icons.open))
                : null,
              failed
                ? h.button.class("open").on("click", Message.ClickedRefresh()).children("Try again")
                : null,
            ),
        ),
    ),
  );
});
const empty = { items: [], more: false };
export const App = Room.make({
  init: ($) => {
    const start = $.set({
      view: "listening",
      listening: null,
      listeningDays: "30",
      listeningLoading: true,
      listeningError: false,
      listeningAppend: false,
      listeningSection: "recent",
      catalogue: null,
      catalogueLoading: true,
      catalogueBusy: false,
      catalogueError: null,
      catalogueAppend: false,
      publicFilter: publicInitial,
      now: null,
      checking: true,
      archive: null,
      access: broadcast ? "private" : "loading",
      filter: initial,
      page: empty,
      index: 0,
      status: "loading",
      stats: false,
      list: false,
    })
      .run(LoadNow.make({}))
      .run(LoadListening.make({ days: "30", cursor: null, append: false }))
      .run(LoadCatalogue.make({ filter: publicInitial, cursor: null, append: false }))
      .run(Clock.make({}));
    return broadcast ? start : start.run(LoadArchive.make({}));
  },
  update: {
    ChangedView: ($, { view }) => $.evolve({ view }),
    ChangedListeningSection: ($, { section }) => $.evolve({ listeningSection: section }),
    ChangedListeningDays: ($, { days }) =>
      $.evolve({
        listeningDays: days,
        listening: null,
        listeningLoading: true,
        listeningError: false,
        listeningAppend: false,
      }).run(LoadListening.make({ days, cursor: null, append: false })),
    LoadedListening: ($, { page, append }) => {
      const previous = $.model.listening;
      const recent =
        append && previous
          ? [
              ...new Map(
                [...previous.recent, ...page.recent].map((play) => [
                  `${play.playedAt}:${play.uri}`,
                  play,
                ]),
              ).values(),
            ]
          : page.recent;
      return $.evolve({
        listening: { ...page, recent },
        listeningLoading: false,
        listeningError: false,
      });
    },
    ListeningFailed: ($) => $.evolve({ listeningLoading: false, listeningError: true }),
    MoreListening: ($) => {
      if ($.model.listeningLoading || !$.model.listening?.nextCursor) {
        return $;
      }
      return $.evolve({ listeningLoading: true, listeningError: false, listeningAppend: true }).run(
        LoadListening.make({
          days: $.model.listeningDays,
          cursor: $.model.listening.nextCursor,
          append: true,
        }),
      );
    },
    RetryListening: ($) =>
      $.evolve({ listeningLoading: true, listeningError: false }).run(
        LoadListening.make({
          days: $.model.listeningDays,
          cursor: $.model.listeningAppend ? ($.model.listening?.nextCursor ?? null) : null,
          append: $.model.listeningAppend,
        }),
      ),
    ChangedPublicFilter: ($, { filter }) =>
      $.evolve({
        publicFilter: filter,
        catalogueLoading: true,
        catalogueError: null,
        catalogueAppend: false,
      }).run(LoadCatalogue.make({ filter, cursor: null, append: false })),
    LoadedCatalogue: ($, { page, append }) => {
      const previous = $.model.catalogue;
      const playlists =
        append && previous
          ? [...new Map([...previous.playlists, ...page.playlists].map((p) => [p.id, p])).values()]
          : page.playlists;
      return $.evolve({
        catalogue: { ...page, playlists },
        catalogueLoading: false,
        catalogueBusy: false,
        catalogueError: null,
      });
    },
    CatalogueFailed: ($, { message }) =>
      $.evolve({ catalogueLoading: false, catalogueBusy: false, catalogueError: message }),
    MorePlaylists: ($) => {
      if ($.model.catalogueLoading || $.model.catalogueError || !$.model.catalogue?.nextCursor) {
        return $;
      }
      return $.evolve({ catalogueLoading: true, catalogueAppend: true }).run(
        LoadCatalogue.make({
          filter: $.model.publicFilter,
          cursor: $.model.catalogue.nextCursor,
          append: true,
        }),
      );
    },
    RetryCatalogue: ($) =>
      $.evolve({ catalogueLoading: true, catalogueError: null }).run(
        LoadCatalogue.make({
          filter: $.model.publicFilter,
          cursor: $.model.catalogueAppend ? ($.model.catalogue?.nextCursor ?? null) : null,
          append: $.model.catalogueAppend,
        }),
      ),
    VisibilityChanged: ($, { id, visible }) => {
      const c = $.model.catalogue;
      if (!c?.editable || !c.token || $.model.catalogueBusy) {
        return $;
      }
      return $.evolve({ catalogueBusy: true, catalogueError: null }).run(
        EditCatalogue.make({
          path: "visibility",
          token: c.token,
          payload: { id, visible, revision: c.revision ?? 0 },
        }),
      );
    },
    PublishCatalogue: ($) => {
      const c = $.model.catalogue;
      if (!c?.editable || !c.token || $.model.catalogueBusy) {
        return $;
      }
      return $.evolve({ catalogueBusy: true, catalogueError: null }).run(
        EditCatalogue.make({
          path: "publish",
          token: c.token,
          payload: { revision: c.revision ?? 0 },
        }),
      );
    },
    CatalogueEdited: ($, { result }) => {
      const c = $.model.catalogue;
      return $.evolve({
        catalogue: c ? { ...c, ...result } : null,
        catalogueBusy: false,
        catalogueError: null,
      });
    },
    LoadedPlayback: ($, { data }) => $.evolve({ now: data, checking: false }),
    Ticked: ($) => {
      const step = $.run(LoadNow.make({})).run(Clock.make({}));
      if (
        $.model.listeningLoading ||
        $.model.view !== "listening" ||
        Date.now() - ($.model.listening?.until ?? 0) < 300_000
      ) {
        return step;
      }
      return step
        .evolve({ listeningLoading: true, listeningAppend: false })
        .run(LoadListening.make({ days: $.model.listeningDays, cursor: null, append: false }));
    },
    ClickedRefresh: ($) => {
      const step = $.evolve({
        checking: true,
        listeningLoading: true,
        listeningAppend: false,
        listeningError: false,
      })
        .run(LoadNow.make({}))
        .run(LoadListening.make({ days: $.model.listeningDays, cursor: null, append: false }));
      return broadcast ? step : step.run(LoadArchive.make({}));
    },
    ArchivePrivate: ($) => $.evolve({ archive: null, access: "private", page: empty }),
    ArchiveFailed: ($) => $.evolve({ archive: null, access: "failed", page: empty }),
    LoadedArchive: ($, { data }) =>
      $.evolve({ archive: data, access: "ready" }).run(LoadPage.make({ filter: $.model.filter })),
    ChangedFilter: ($, { filter }) => {
      const step = $.evolve({ filter, status: "loading", stats: false }).run(
        LoadPage.make({ filter }),
      );
      return $.model.stats ||
        (filter.offset !== $.model.filter.offset && filter.q === $.model.filter.q)
        ? step.run(ShowRecord.make({}).pipe(Command.asNoop))
        : step;
    },
    LoadedPage: ($, { page }) => $.evolve({ page, index: 0, status: "ready" }),
    PageFailed: ($) => $.evolve({ page: empty, status: "failed" }),
    SelectedRecord: ($, { index }) =>
      $.evolve({ index }).run(ShowRecord.make({}).pipe(Command.asNoop)),
    SteppedRecord: ($, { index }) => $.evolve({ index }),
    ToggledStats: ($) => $.evolve({ stats: (v) => !v }),
    ToggledList: ($) => $.evolve({ list: (v) => !v }),
  },
  view: (h, m) =>
    h.div.children(
      h.header.children(
        h.a
          .class(m.checking ? "brand checking" : "brand")
          .attr("href", "/")
          .children(
            h.img.class("mark").attr("src", "/favicon.svg").attr("alt", ""),
            "Listening room",
          ),
        h.nav
          .class("room-navigation")
          .attr("aria-label", "Music")
          .children(
            h.button
              .attr("aria-pressed", m.view === "listening" ? "true" : "false")
              .on("click", Message.ChangedView({ view: "listening" }))
              .children("Listening"),
            h.button
              .attr("aria-pressed", m.view === "playlists" ? "true" : "false")
              .on("click", Message.ChangedView({ view: "playlists" }))
              .children("Playlists"),
            m.archive
              ? h.button
                  .on("click", Message.ToggledStats())
                  .children(m.stats ? "Records" : "Archive stats")
              : null,
          ),
        Playback(h, m),
      ),
      (m.access === "ready" || m.access === "loading") && !m.stats ? Shelf(h, m) : null,
      m.archive && m.stats ? Stats(h, m) : null,
      m.access === "failed"
        ? h.button
            .class("empty")
            .on("click", Message.ClickedRefresh())
            .children("Archive unavailable. Try again")
        : null,
      m.access === "private" && !broadcast ? Broadcast(h, m) : null,
      m.access === "private" && m.view === "listening" ? ListeningDashboard(h, m) : null,
      m.access === "private" && m.view === "playlists" ? PublicShelf(h, m) : null,
    ),
});
