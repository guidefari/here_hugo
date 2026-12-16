import { Command } from "@effect/ui";
import { Effect } from "effect";
import { safeLink } from "./data";
import {
  Room,
  Message,
  LoadNow,
  LoadArchive,
  LoadPage,
  Clock,
  initial,
  Cover,
  Icon,
  number,
} from "./room";
import type { Model } from "./room";
import { Shelf } from "./Shelf";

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
    h.h2.children("Listening history"),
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
const Playback = Room.fragment((h, m: typeof Model.Type) => {
  const track = m.now?.track;
  const link = safeLink(track?.url ?? null);
  const state = m.now?.state ?? "disconnected";
  const label = {
    idle: "Nothing playing",
    playing: "Now playing",
    paused: "Paused",
    disconnected: "Playback unavailable",
  }[state];
  return h.div
    .class("playback")
    .children(
      track ? Cover(h, track.artwork, track.title) : null,
      h.div.children(
        h.span.children(label),
        track ? h.strong.children(`${track.title} · ${track.artist}`) : null,
      ),
      link
        ? h.a
            .attr("href", link)
            .attr("target", "_blank")
            .attr("rel", "noreferrer")
            .attr("aria-label", "Open current track")
            .children(Icon(h, "M6 18 18 6 M6 6h12v12"))
        : null,
      h.button
        .attr("aria-label", "Refresh playback and archive")
        .on("click", Message.ClickedRefresh())
        .children(Icon(h, "M20 11a8 8 0 1 0-2 6M20 5v6h-6")),
    );
});
const empty = { items: [], more: false };
export const App = Room.make({
  init: ($) =>
    $.set({
      now: null,
      archive: null,
      access: "loading",
      filter: initial,
      page: empty,
      index: 0,
      status: "loading",
      stats: false,
      list: false,
    })
      .run(LoadNow.make({}))
      .run(Clock.make({}))
      .run(LoadArchive.make({})),
  update: {
    LoadedPlayback: ($, { data }) => $.evolve({ now: data }),
    Ticked: ($) => $.run(LoadNow.make({})).run(Clock.make({})),
    ClickedRefresh: ($) => $.run(LoadNow.make({})).run(LoadArchive.make({})),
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
    ToggledStats: ($) => $.evolve({ stats: (v) => !v }),
    ToggledList: ($) => $.evolve({ list: (v) => !v }),
  },
  view: (h, m) =>
    h.div.children(
      h.header.children(
        h.a
          .class("brand")
          .attr("href", "/")
          .children(Icon(h, "M2 10v4M6 6v12M10 2v20M14 7v10M18 4v16M22 10v4"), "Listening room"),
        m.archive
          ? h.button
              .class("history")
              .on("click", Message.ToggledStats())
              .children(m.stats ? "Back to records" : "Listening stats")
          : null,
        Playback(h, m),
      ),
      m.access === "ready" && !m.stats ? Shelf(h, m) : null,
      m.archive && m.stats ? Stats(h, m) : null,
      m.access === "loading" ? h.p.class("empty").children("Opening the archive…") : null,
      m.access === "failed"
        ? h.button
            .class("empty")
            .on("click", Message.ClickedRefresh())
            .children("Archive unavailable. Try again")
        : null,
      m.access === "private"
        ? h.main
            .class("public")
            .children(
              m.now?.track ? Cover(h, m.now.track.artwork, m.now.track.title) : null,
              h.h1.children(m.now?.track?.title ?? "Off air"),
              h.p.children(m.now?.track?.artist ?? "Nothing playing right now."),
            )
        : null,
    ),
});
