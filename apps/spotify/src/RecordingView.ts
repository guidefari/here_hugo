import { Match } from "effect";
import { providerName } from "./provider";
import type { RecordingPage } from "../shared/recording";
import { reminderArtwork } from "../shared/reminder-artwork";
import { remindersEnabled, safeLink } from "./data";
import { ReminderAction } from "./ReminderAction";
import { albumHref, labelHref, localDay, monthLabel, recordingHref } from "./route";
import { ArtistCredit } from "./ArtistCredit";
import { CreditName } from "./CreditName";
import { albumCreditHref, isSpotifyUrl, namesFor } from "./credit-links";
import { Cover, Message, Room, number } from "./room";
import type { Model } from "./room";
import "./recording.css";

type Page = typeof RecordingPage.Type;

const TimelineLink = Room.fragment((h, label: string, timestamp: number) => {
  const date = new Date(timestamp);
  return h.a
    .attr("href", `#/timeline?day=${localDay(date)}`)
    .children(
      h.span.children(label),
      h.time.attr("datetime", date.toISOString()).children(when(timestamp)),
    );
});

function duration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return ms > 0 && seconds === 0
    ? "under 1 sec"
    : `${Math.floor(seconds / 60)} min ${seconds % 60} sec`;
}

const when = (timestamp: number) =>
  new Date(timestamp).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

const History = Room.fragment((h, page: Page) => {
  const { plays, measured, measuredMs, qualified, first, last, months } = page;
  const peak = Math.max(1, ...months.map((row) => row.plays));
  const facts = [
    first !== null ? TimelineLink(h, "First played", first) : null,
    last !== null && last !== first ? TimelineLink(h, "Last played", last) : null,
    measured !== null && measuredMs !== null && measured > 0
      ? h.span.children(
          `${duration(measuredMs)} measured over ${number(measured)} of ${number(plays)} ${plays === 1 ? "play" : "plays"}`,
        )
      : null,
    qualified !== null ? h.span.children(`${number(qualified)} qualifying scrobbles`) : null,
  ].filter((fact) => fact !== null);
  return h.section.class("recording-plays").children(
    h.div
      .class("divider")
      .attr("data-tone", "5")
      .children(
        h.h2.children(
          plays === 0 ? "No timed plays yet" : `${number(plays)} ${plays === 1 ? "play" : "plays"}`,
        ),
        h.span.children("Timed Spotify plays. Apple Music doesn’t share play times."),
      ),
    facts.length ? h.p.class("recording-days").children(...facts) : null,
    months.length > 1
      ? h.ol
          .class("recording-months")
          .attr("aria-label", "Plays by month, UTC")
          .children(
            ...months.map(({ month, plays }) =>
              h.li.key(month).children(
                h.time.attr("datetime", month).children(monthLabel(month)),
                h.span
                  .class("recording-bar")
                  .attr("aria-hidden", "true")
                  .children(h.span.style({ width: `${(100 * plays) / peak}%` })),
                h.strong.children(number(plays)),
              ),
            ),
          )
      : null,
    months.length > 1 ? h.p.class("recording-note").children("Months in UTC, on one scale.") : null,
  );
});

const HeadingAlbum = Room.fragment((h, page: Page) => {
  const album = page.primaryAlbum || page.editions[0]?.album;
  const href = page.primaryAlbum ? albumHref(page.primaryAlbumRef) : null;
  return album && (album !== page.title || href)
    ? h.p.children(CreditName(h, album, href ?? albumCreditHref(page.artist, album)))
    : null;
});

type EditionsInput = { page: Page; commaNames: ReadonlyArray<string> };

const Editions = Room.fragment((h, { page, commaNames }: EditionsInput) =>
  h.section.children(
    h.div.class("divider").attr("data-tone", "2").children(h.h2.children("Editions")),
    page.editions.length
      ? h.ol.children(
          ...page.editions.map((edition) => {
            const { title, artist, album, url, artistRefs, albumRef } = edition;
            const link = safeLink(url);
            const provider = providerName(link) ?? "";
            return h.li
              .class("recording-edition")
              .children(
                h.div.children(
                  h.strong.children(title),
                  h.p.children(
                    ArtistCredit(h, artist, artistRefs, namesFor(isSpotifyUrl(url), commaNames)),
                    artist && album ? " · " : "",
                    CreditName(h, album, albumHref(albumRef) ?? albumCreditHref(artist, album)),
                  ),
                  edition.label
                    ? h.p.children(
                        "Label ",
                        h.a.attr("href", labelHref(edition.label)).children(edition.label),
                      )
                    : null,
                ),
                link
                  ? h.a
                      .attr("href", link)
                      .attr("target", "_blank")
                      .attr("rel", "noreferrer")
                      .class("button")
                      .attr("aria-label", `Open ${title} on ${provider}`)
                      .children(`Open in ${provider}`)
                  : null,
                remindersEnabled && recordingHref(link)
                  ? ReminderAction(h, { kind: "track", title, url: link }, true)
                  : null,
              );
          }),
        )
      : h.p.children("No editions available."),
  ),
);

const Playlists = Room.fragment((h, playlists: Page["playlists"]) =>
  h.section.children(
    h.div
      .class("divider")
      .attr("data-tone", "3")
      .children(
        h.h2.children("On playlists"),
        playlists ? h.span.children("Public Spotify playlists, 16 Dec 2026 snapshot") : null,
      ),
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
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home recording")
    .attr("aria-live", "polite")
    .children(
      Match.value(m.recording).pipe(
        Match.when({ status: "ready" }, ({ page }) =>
          h.div.children(
            h.div
              .class("recording-heading")
              .children(
                h.div
                  .class("deck")
                  .children(
                    h.div.class("disc").attr("aria-hidden", "true"),
                    Cover(h, reminderArtwork(page.image), page.title, true),
                  ),
                h.div
                  .class("view-heading")
                  .children(
                    h.h1.children(page.title),
                    h.p
                      .class("recording-artist")
                      .children(
                        ArtistCredit(
                          h,
                          page.artist,
                          page.primaryArtistRefs,
                          namesFor(!m.recordingId?.startsWith("apple:"), m.creditNames),
                        ),
                      ),
                    HeadingAlbum(h, page),
                  ),
              ),
            History(h, page),
            Editions(h, { page, commaNames: m.creditNames }),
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
