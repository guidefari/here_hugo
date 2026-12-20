import { listeningLink } from "../../../packages/spotify-api/listening";
import { shiftDay } from "../shared/timeline";
import type { Observation, TimelinePage } from "../shared/timeline";
import { FeedEntry } from "./ListeningParts";
import { artFor } from "./listening-art";
import { localDay } from "./route";
import { Message, Room } from "./room";
import type { Model } from "./room";
import "./timeline.css";

const reasons: Record<typeof Observation.Type.reason, string> = {
  advanced: "New entries in the recent list",
  baseline: "First snapshot. These songs may be older.",
  gap: "Checks resumed after a gap. Some songs may have appeared before.",
  uncertain: "The list changed. Which songs are new is unclear.",
};

const TimelineList = Room.fragment((h, page: typeof TimelinePage.Type) => {
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: page.zone,
    timeZoneName: "shortOffset",
  });
  const stamp = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: page.zone,
    timeZoneName: "shortOffset",
  });
  return h.ol.class("recent-list recent-feed").children(
    ...page.entries.flatMap((entry) => {
      if (entry.kind === "play") {
        return [
          FeedEntry(h, {
            clock: time,
            key: `${entry.playedAt}:${entry.uri}`,
            source: entry.uri.startsWith("lastfm:") ? "lastfm" : "spotify",
            title: entry.title || "Untitled",
            artist: entry.artist,
            album: entry.album,
            href: listeningLink(entry.uri),
            art: artFor(page.artwork, entry.uri),
            playedAt: entry.playedAt,
          }),
        ];
      }
      const key = `apple:${entry.observedAt}`;
      const checked =
        entry.checkedAt > entry.observedAt
          ? ` · Last checked ${stamp.format(entry.checkedAt)}`
          : "";
      return [
        h.li
          .key(key)
          .class("day-heading source-heading")
          .children(
            h.span.children(`Apple Music · Observed ${time.format(entry.observedAt)}`),
            h.small.children(`${reasons[entry.reason]}${checked}`),
          ),
        ...entry.songs.map((song, index) =>
          FeedEntry(h, {
            key: `${key}:${index}`,
            source: "apple",
            title: song.title || "Untitled",
            artist: song.artist,
            album: song.album,
            href: song.url,
            art: song.artwork,
            playedAt: null,
          }),
        ),
      ];
    }),
  );
});

export const TimelineView = Room.fragment((h, m: typeof Model.Type) => {
  const { day, timeline: page, timelineStatus: status } = m;
  const today = localDay(new Date());
  const plays = page?.entries.filter((entry) => entry.kind === "play").length ?? 0;
  const zone = page?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  return h.main.class("listening-home timeline").children(
    h.div
      .class("view-heading")
      .children(
        h.h1.children("Timeline"),
        h.p.children(
          page ? `${plays} timestamped ${plays === 1 ? "play" : "plays"} shown · ${zone}` : zone,
        ),
      ),
    h.nav
      .class("timeline-days")
      .attr("aria-label", "Listening day")
      .children(
        day > "1970-01-01"
          ? h.a.attr("href", `#/timeline?day=${shiftDay(day, -1)}`).children("Previous day")
          : null,
        h.input
          .attr("type", "date")
          .attr("min", "1970-01-01")
          .attr("max", today)
          .attr("aria-label", "Jump to day")
          .value(day)
          .on("change", ({ value }) => Message.SelectedDay({ day: value })),
        day < today
          ? h.a.attr("href", `#/timeline?day=${shiftDay(day, 1)}`).children("Next day")
          : null,
        day < today ? h.a.attr("href", "#/timeline").children("Today") : null,
      ),
    page?.coverageWarning
      ? h.p.class("coverage-warning").children("Spotify coverage may be incomplete for this day.")
      : null,
    page?.entries.some((entry) => entry.kind === "observation")
      ? h.p
          .class("timeline-note")
          .children(
            "Apple Music shares a recent list without play times. Snapshots can overlap, so only Spotify and Last.fm records count toward plays.",
          )
      : null,
    page && !page.entries.length
      ? h.p
          .class("listening-empty")
          .children("No public records for this day. Listening history may have gaps.")
      : null,
    page ? TimelineList(h, page) : null,
    status === "loading"
      ? h.p.attr("role", "status").class("listening-loading").children("Loading timeline…")
      : null,
    status === "failed"
      ? h.p.attr("role", "alert").class("coverage-warning").children("Couldn’t load the timeline.")
      : null,
    status !== "loading" && (page?.nextCursor || status === "failed")
      ? h.button
          .class("more-listening")
          .attr("data-auto-load", String(status !== "failed"))
          .on("click", Message.MoreTimeline())
          .children(status === "failed" ? "Retry" : "Load earlier entries")
      : null,
  );
});
