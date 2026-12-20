import { Match } from "effect";
import type { RecordingPage } from "../shared/recording";
import { reminderArtwork } from "../shared/reminder-artwork";
import { remindersEnabled, safeLink } from "./data";
import { ReminderAction } from "./ReminderAction";
import { labelHref, localDay, monthLabel, recordingHref } from "./route";
import { Cover, Message, Room, number } from "./room";
import type { Model } from "./room";
import "./recording.css";

type Page = typeof RecordingPage.Type;

const TimelineLink = Room.fragment((h, label: string, timestamp: number) => {
  const date = new Date(timestamp);
  return h.a
    .attr("href", `#/timeline?day=${localDay(date)}`)
    .children(
      `${label}: `,
      h.time
        .attr("datetime", date.toISOString())
        .children(date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })),
    );
});

function duration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return ms > 0 && seconds === 0
    ? "under 1 sec"
    : `${Math.floor(seconds / 60)} min ${seconds % 60} sec`;
}

const History = Room.fragment((h, page: Page) => {
  const { plays, measured, measuredMs, qualified, first, last, months } = page;
  const peak = Math.max(1, ...months.map((row) => row.plays));
  return h.section.children(
    h.h2.children(`${number(plays)} recorded ${plays === 1 ? "play" : "plays"}`),
    h.p.children(
      "History may have gaps. Apple Music snapshots have no play times and don’t count toward plays.",
    ),
    h.div
      .class("recording-days")
      .children(
        first !== null ? TimelineLink(h, "First recorded", first) : null,
        last !== null ? TimelineLink(h, "Last recorded", last) : null,
      ),
    h.p.children(
      measured === null
        ? null
        : `Listening time known for ${number(measured)} of ${number(plays)} plays.`,
      measuredMs === null
        ? " Total listening time unavailable."
        : ` Measured listening time: ${duration(measuredMs)}.`,
      qualified === null
        ? " Scrobble count unavailable."
        : ` Known qualifying scrobbles: ${number(qualified)}.`,
    ),
    months.length
      ? h.section.children(
          h.h2.children("Plays by month (UTC)"),
          h.ol
            .class("recording-months")
            .children(
              ...months.map(({ month, plays }) =>
                h.li
                  .key(month)
                  .children(
                    h.time.attr("datetime", month).children(monthLabel(month)),
                    h.span.attr("aria-hidden", "true").style({ width: `${(100 * plays) / peak}%` }),
                    h.strong.children(number(plays)),
                  ),
              ),
            ),
        )
      : null,
  );
});

const Editions = Room.fragment((h, page: Page) =>
  h.section.children(
    h.h2.children("Editions"),
    page.editions.length
      ? h.ol.children(
          ...page.editions.map((edition) => {
            const { title, artist, album, url } = edition;
            const link = safeLink(url);
            const provider = Match.value(link && new URL(link).hostname).pipe(
              Match.when("open.spotify.com", () => "Spotify"),
              Match.when("music.apple.com", () => "Apple Music"),
              Match.whenOr("tidal.com", "listen.tidal.com", () => "TIDAL"),
              Match.orElse((host) => host ?? ""),
            );
            return h.li
              .class("recording-edition")
              .children(
                h.div.children(
                  h.strong.children(title),
                  h.p.children([artist, album].filter(Boolean).join(" · ")),
                  edition.label
                    ? h.p.children(
                        "Record label: ",
                        h.a.attr("href", labelHref(edition.label)).children(edition.label),
                      )
                    : null,
                ),
                link
                  ? h.a
                      .attr("href", link)
                      .attr("target", "_blank")
                      .attr("rel", "noreferrer")
                      .attr("aria-label", `Open ${title} on ${provider}`)
                      .children(provider)
                  : null,
                remindersEnabled && recordingHref(link)
                  ? ReminderAction(h, { kind: "track", title, url: link })
                  : null,
              );
          }),
        )
      : h.p.children("No editions available."),
  ),
);

const Playlists = Room.fragment((h, playlists: Page["playlists"]) =>
  h.section.children(
    h.h2.children("Playlists"),
    playlists ? h.p.children("Public Spotify playlists in the 16 December 2026 snapshot.") : null,
    Match.value(playlists).pipe(
      Match.when(null, () => h.p.children("Playlist membership is unavailable.")),
      Match.orElse((items) =>
        items.length
          ? h.ol.children(
              ...items.map(({ title, url }) => {
                const link = safeLink(url);
                return h.li.children(
                  link
                    ? h.a
                        .attr("href", link)
                        .attr("target", "_blank")
                        .attr("rel", "noreferrer")
                        .children(title)
                    : title,
                );
              }),
            )
          : h.p.children("No matching public playlists found."),
      ),
    ),
  ),
);

export const RecordingView = Room.fragment((h, m: typeof Model.Type) =>
  h.main
    .class("listening-home recording")
    .attr("aria-live", "polite")
    .children(
      Match.value(m.recording).pipe(
        Match.when({ status: "ready" }, ({ page }) =>
          h.div.children(
            h.div
              .class("recording-heading")
              .children(
                Cover(h, reminderArtwork(page.image), page.title, true),
                h.div
                  .class("view-heading")
                  .children(h.h1.children(page.title), h.p.children(page.artist)),
              ),
            History(h, page),
            Editions(h, page),
            Playlists(h, page.playlists),
          ),
        ),
        Match.orElse(({ status }) =>
          h.div.class("listening-notice").children(
            h.h1.children("Recording"),
            h.p.attr("role", "status").children(
              Match.value(status).pipe(
                Match.when("loading", () => "Loading recording…"),
                Match.when(
                  "syncing",
                  () => "Listening history is still syncing. Try again shortly.",
                ),
                Match.when("unavailable", () => "This recording is unavailable."),
                Match.when("failed", () => "Couldn’t load this recording."),
                Match.exhaustive,
              ),
            ),
            status === "syncing" || status === "failed"
              ? h.button.on("click", Message.RetryRecording()).children("Retry")
              : null,
          ),
        ),
      ),
    ),
);
