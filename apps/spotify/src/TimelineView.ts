import { mergeLog } from "./recent-feed";
import type { TimelinePage } from "../shared/timeline";
import { LogList } from "./ListeningParts";
import { ListeningControls } from "./ListeningControls";
import { Message, Room } from "./room";
import type { Model } from "./room";
import "./timeline.css";

const dayTitle = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const shortDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

type ListInput = { page: typeof TimelinePage.Type; commaNames: ReadonlyArray<string> };

const TimelineList = Room.fragment((h, { page, commaNames }: ListInput) => {
  const format = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: page.zone,
  });
  const rows = mergeLog({
    plays: page.entries.filter((entry) => entry.kind === "play"),
    artwork: page.artwork,
    observations: page.entries.filter((entry) => entry.kind === "observation"),
    now: Date.now(),
    from: null,
  }).filter((row) => row.type !== "heading" || row.group);
  const label = shortDay.format(new Date(`${page.day}T00:00:00Z`));
  return h.section
    .class("log-block")
    .attr("aria-label", "Plays this day")
    .children(
      LogList(h, {
        rows: [
          { type: "heading", key: `day:${page.day}`, label, note: null, group: false },
          ...rows,
        ],
        scope: "timeline",
        commaNames,
        format,
      }),
    );
});

export const TimelineView = Room.fragment((h, m: typeof Model.Type) => {
  const { day, timeline: page, timelineStatus: status } = m;
  const plays = page?.entries.filter((entry) => entry.kind === "play").length ?? 0;
  const apple =
    page?.entries.reduce(
      (count, entry) => (entry.kind === "observation" ? count + entry.songs.length : count),
      0,
    ) ?? 0;
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home timeline")
    .children(
      h.div
        .class("view-heading")
        .children(
          h.h1.children(dayTitle.format(new Date(`${day}T00:00:00Z`))),
          page
            ? h.p.children(
                `${plays} ${plays === 1 ? "play" : "plays"}${apple ? ` · ${apple} seen on Apple Music` : ""}`,
              )
            : null,
        ),
      ListeningControls(h, m),
      page?.coverageWarning
        ? h.p.class("coverage-warning").children("Some Spotify plays may be missing on this day.")
        : null,
      page && !page.entries.length
        ? h.p.class("listening-empty").children("Nothing recorded on this day.")
        : null,
      page ? TimelineList(h, { page, commaNames: m.creditNames }) : null,
      status === "loading"
        ? h.p.attr("role", "status").class("listening-loading").children("Loading the day…")
        : null,
      status === "failed"
        ? h.p.attr("role", "alert").class("coverage-warning").children("Couldn’t load this day.")
        : null,
      status !== "loading" && (page?.nextCursor || status === "failed")
        ? h.button
            .class("more-listening")
            .attr("data-auto-load", String(status !== "failed"))
            .on("click", Message.MoreTimeline())
            .children(status === "failed" ? "Try again" : "Load earlier plays")
        : null,
    );
});
