import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { Archive, NowPlaying, readArchive, readNowPlaying, safeLink } from "./data";

const Model = Schema.Struct({
  now: Schema.NullOr(NowPlaying),
  nowStatus: Schema.Literals(["loading", "ready", "error"]),
  archive: Schema.NullOr(Archive),
  archiveStatus: Schema.Literals(["loading", "ready", "private", "error"]),
  selectedYear: Schema.NullOr(Schema.Number),
});

const Message = UiSchema.TaggedEnum({
  NowLoaded: { data: NowPlaying },
  NowFailed: {},
  ArchiveLoaded: { data: Archive },
  ArchivePrivate: {},
  ArchiveFailed: {},
  Refresh: {},
  Tick: {},
  SelectYear: { year: Schema.Number },
});

const LoadNow = Command.make("listening/now", { args: {}, mode: "switch" }, () =>
  Effect.tryPromise({ try: readNowPlaying, catch: () => "unavailable" }).pipe(
    Effect.match({
      onSuccess: (data) => Message.NowLoaded({ data }),
      onFailure: () => Message.NowFailed(),
    }),
  ),
);

const Tick = Command.make("listening/clock", { args: {}, mode: "switch" }, () =>
  Effect.sleep("30 seconds").pipe(Effect.as(Message.Tick())),
);

const LoadArchive = Command.make("listening/archive", { args: {}, mode: "switch" }, () =>
  Effect.tryPromise({ try: readArchive, catch: () => "unavailable" }).pipe(
    Effect.match({
      onSuccess: (result) =>
        result.status === "private"
          ? Message.ArchivePrivate()
          : Message.ArchiveLoaded({ data: result.data }),
      onFailure: () => Message.ArchiveFailed(),
    }),
  ),
);

const number = new Intl.NumberFormat();
const hours = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const date = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(parsed);
};

const Definition = Html.component({ name: "ListeningRoom", model: Model, message: Message });

const Now = Definition.fragment((h, model: typeof Model.Type) => {
  const track = model.now?.track;
  const state = model.now?.state;
  let status = "Checking playback";
  if (model.nowStatus === "error") {
    status = "Playback unavailable";
  }
  if (state === "playing") {
    status = "Playing now";
  }
  if (state === "paused") {
    status = "Paused";
  }
  if (state === "idle") {
    status = "Nothing playing";
  }
  if (state === "disconnected") {
    status = "Not connected";
  }
  const artwork = safeLink(track?.artwork ?? null);
  const link = safeLink(track?.url ?? null);

  return h.section
    .class("now-section")
    .attr("aria-labelledby", "now-heading")
    .children(
      h.div
        .class("section-heading")
        .children(
          h.h2.attr("id", "now-heading").children("On the turntable"),
          h.span
            .class("live-label")
            .children(h.span.class(state === "playing" ? "dot active" : "dot"), status),
        ),
      h.div.class("now-content").children(
        h.div.class("artwork").children(
          artwork
            ? h.img.attr("src", artwork).attr("alt", `Album artwork for ${track?.album ?? ""}`)
            : h.div
                .class("artwork-empty")
                .attr("aria-hidden", "true")
                .children(h.span.class("record").children(h.span.class("record-center"))),
        ),
        h.div
          .class("track-info")
          .children(
            h.p.class("track-label").children(track ? "CURRENT SELECTION" : "THE LISTENING ROOM"),
            h.h3.children(track?.title ?? "A little quiet right now."),
            h.p
              .class("artist")
              .children(track ? track.artist : "There’s no track to show at the moment."),
            track ? h.p.class("album").children(track.album) : h.span(),
            link
              ? h.a
                  .class("track-link")
                  .attr("href", link)
                  .attr("target", "_blank")
                  .attr("rel", "noopener noreferrer")
                  .children("Open track", h.span.attr("aria-hidden", "true").children(" ↗"))
              : h.span(),
          ),
      ),
    );
});

const ArchiveView = Definition.fragment((h, model: typeof Model.Type) => {
  const archive = model.archive;
  if (!archive) {
    let title = "Loading the archive";
    let text = "Gathering listening history.";
    if (model.archiveStatus === "private") {
      title = "The archive is private";
      text = "Listening history is only available to its owner. Now playing remains public.";
    }
    if (model.archiveStatus === "error") {
      title = "The archive is unavailable";
      text = "Listening history couldn’t be loaded. Try refreshing in a moment.";
    }
    return h.section
      .class("archive-section")
      .attr("aria-labelledby", "archive-heading")
      .children(
        h.div
          .class("section-heading")
          .children(h.h2.attr("id", "archive-heading").children("Listening archive")),
        h.div.class("empty-state").children(h.h3.children(title), h.p.children(text)),
      );
  }
  const years = [...archive.years].sort((a, b) => b.year - a.year);
  const selected = years.find((item) => item.year === model.selectedYear) ?? years[0];
  const maxEvents = Math.max(1, ...years.map((year) => year.events));
  return h.section
    .class("archive-section")
    .attr("aria-labelledby", "archive-heading")
    .children(
      h.div
        .class("section-heading")
        .children(
          h.div.children(
            h.h2.attr("id", "archive-heading").children("Listening archive"),
            h.p.children("Spotify music history, including skips. Last.fm is counted separately."),
          ),
          h.span.class("private-label").children("PRIVATE OVERVIEW"),
        ),
      h.div.class("stats").children(
        ...[
          ["Listening events", number.format(archive.events)],
          ["Distinct tracks", number.format(archive.tracks)],
          ["Hours listened", hours.format(archive.hours)],
          [
            "Last.fm scrobbles",
            archive.scrobbles === null ? "Pending" : number.format(archive.scrobbles),
          ],
        ].map(([label, value]) =>
          h.div
            .class("stat")
            .children(h.span.children(label ?? ""), h.strong.children(value ?? "")),
        ),
      ),
      archive.library
        ? h.p
            .class("empty-copy")
            .children(
              `${number.format(archive.library.matched)} of ${number.format(archive.library.saved)} saved Spotify tracks appear in your history. Your ${number.format(archive.library.playlists)} Spotify playlists contain ${number.format(archive.library.entries)} entries.`,
            )
        : h.span(),
      archive.overlap
        ? h.p
            .class("empty-copy")
            .children(
              `Spotify, Apple Music and TIDAL: ${number.format(archive.overlap.entries)} saves across ${number.format(archive.overlap.groups)} recording groups. ${number.format(archive.overlap.shared)} appear on multiple services, including ${number.format(archive.overlap.allThree)} on all three. Tracks without a recording code stay separate.`,
            )
        : h.span(),
      h.div.class("archive-grid").children(
        h.section
          .class("years")
          .attr("aria-labelledby", "years-heading")
          .children(
            h.div
              .class("subheading")
              .children(
                h.h3.attr("id", "years-heading").children("Explore by year"),
                h.span.children("Select a year"),
              ),
            years.length === 0
              ? h.p.class("empty-copy").children("No yearly listening history yet.")
              : h.div.class("year-list").children(
                  ...years.map((year) =>
                    h.button
                      .class(year.year === selected?.year ? "year-row selected" : "year-row")
                      .attr("type", "button")
                      .attr("aria-pressed", year.year === selected?.year ? "true" : "false")
                      .on("click", Message.SelectYear({ year: year.year }))
                      .children(
                        h.span.class("year-name").children(String(year.year)),
                        h.span
                          .class("year-bar")
                          .attr("aria-hidden", "true")
                          .children(
                            h.span.style({
                              width: `${Math.max(2, (year.events / maxEvents) * 100)}%`,
                            }),
                          ),
                        h.span.class("year-count").children(number.format(year.events)),
                      ),
                  ),
                ),
            selected
              ? h.p
                  .class("year-detail")
                  .children(
                    `${selected.year}: ${number.format(selected.events)} listening events · ${hours.format(selected.hours)} hours`,
                  )
              : h.span(),
          ),
        h.section
          .class("recent")
          .attr("aria-labelledby", "recent-heading")
          .children(
            h.div
              .class("subheading")
              .children(
                h.h3.attr("id", "recent-heading").children("Recently listened"),
                h.span.children("ALL YEARS"),
              ),
            archive.recent.length === 0
              ? h.p.class("empty-copy").children("No recent listening history yet.")
              : h.ol
                  .class("recent-list")
                  .children(
                    ...archive.recent.map((item) =>
                      h.li.children(
                        h.div
                          .class("recent-track")
                          .children(h.strong.children(item.title), h.span.children(item.artist)),
                        h.time.attr("datetime", item.endedAt).children(date(item.endedAt)),
                      ),
                    ),
                  ),
          ),
      ),
    );
});

export const App = Definition.make({
  init: ($) =>
    $.set({
      now: null,
      nowStatus: "loading",
      archive: null,
      archiveStatus: "loading",
      selectedYear: null,
    })
      .run(LoadNow.make({}))
      .run(Tick.make({}))
      .run(LoadArchive.make({})),
  update: {
    NowLoaded: ($, { data }) => $.evolve({ now: data, nowStatus: "ready" }),
    NowFailed: ($) => $.evolve({ now: null, nowStatus: "error" }),
    ArchiveLoaded: ($, { data }) => $.evolve({ archive: data, archiveStatus: "ready" }),
    ArchivePrivate: ($) =>
      $.evolve({ archive: null, archiveStatus: "private", selectedYear: null }),
    ArchiveFailed: ($) => $.evolve({ archive: null, archiveStatus: "error", selectedYear: null }),
    SelectYear: ($, { year }) => $.evolve({ selectedYear: year }),
    Tick: ($) => $.run(LoadNow.make({})).run(Tick.make({})),
    Refresh: ($) =>
      $.evolve({ nowStatus: "loading", archiveStatus: "loading", archive: null, now: null })
        .run(LoadNow.make({}))
        .run(LoadArchive.make({})),
  },
  view: (h, model) =>
    h.div
      .class("page")
      .children(
        h.header
          .class("site-header")
          .children(
            h.a
              .class("brand")
              .attr("href", "/")
              .children(
                h.span.class("brand-mark").attr("aria-hidden", "true").children("♪"),
                "Listening room",
              ),
            h.span.class("header-note").children("A PERSONAL MUSIC JOURNAL"),
          ),
        h.main
          .class("main")
          .children(
            h.div
              .class("intro")
              .children(
                h.div.children(
                  h.h1.children("Music, lately."),
                  h.p.children(
                    "A small window into what’s playing, and everything that came before.",
                  ),
                ),
                h.button
                  .class("refresh")
                  .attr("type", "button")
                  .on("click", Message.Refresh())
                  .children("Refresh", h.span.attr("aria-hidden", "true").children(" ↻")),
              ),
            Now(h, model),
            ArchiveView(h, model),
          ),
        h.footer
          .class("footer")
          .children(
            h.span.children("Listening room"),
            h.span.children("Made for the love of listening."),
          ),
      ),
});
