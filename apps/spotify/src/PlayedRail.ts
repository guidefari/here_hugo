import { pickArt } from "./cover-url";
import { safeLink } from "./data";
import { noPlayTimes } from "./ListeningParts";
import { ListeningStatus } from "./ListeningStatus";
import { Notice, ShowMore } from "./Notice";
import { ownerPlayback, QueueButton, RowPlay } from "./OwnerPlayerControls";
import { sessionsOf } from "./sessions";
import type { Session } from "./sessions";
import type { RecentEntry, RecentRow } from "./recent-feed";
import { albumHref, albumTarget, homeListHref, recordingHref } from "./route";
import { Cover, Message, Room } from "./room";
import type { Model } from "./room";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

function heardAt(entry: RecentEntry) {
  if (entry.playedAt !== null) {
    return clock.format(entry.playedAt);
  }
  if (entry.heard) {
    return `heard ${clock.format(entry.heard.at)}`;
  }
  return entry.seen ? `seen ${clock.format(entry.seen.at)}` : null;
}

const artOf = (entry: RecentEntry) =>
  entry.source === "apple" || entry.source === "lastfm"
    ? entry.art
    : pickArt(entry.art, entry.albumRef, safeLink(entry.href));

const Song = Room.fragment((h, entry: RecentEntry) => {
  const href = recordingHref(entry.href);
  const time = heardAt(entry);
  return h.li
    .key(entry.key)
    .children(
      href ? h.a.attr("href", href).children(entry.title) : h.span.children(entry.title),
      time ? h.span.class("played-time").children(time) : null,
    );
});

const Summary = Room.fragment((h, session: Session) => {
  const [first] = session.entries;
  const many = session.entries.length > 1;
  return [
    Cover(h, artOf(first), first.album || first.title, "row"),
    h.span
      .class("played-text")
      .children(
        h.strong.class("played-title").children(many ? first.album : first.title),
        h.span
          .class("played-credit")
          .children(many ? `${first.artist} · ${session.entries.length} songs` : first.artist),
      ),
    heardAt(first)
      ? h.span.class("played-time").children(heardAt(first))
      : h.span.class("played-time").attr("title", noPlayTimes).children("Apple"),
  ];
});

const Item = Room.fragment((h, input: { session: Session; m: typeof Model.Type }) => {
  const { session, m } = input;
  const [first] = session.entries;
  const many = session.entries.length > 1;
  const href = many ? null : recordingHref(first.href);
  const playback = ownerPlayback(m);
  const album = albumHref(first.albumRef);
  const target = albumTarget(album ?? "");
  const albumUrl =
    target?.service === "spotify" ? `https://open.spotify.com/album/${target.id}` : null;
  return h.li
    .key(session.key)
    .class("played-item")
    .children(
      many
        ? h.details.children(
            h.summary.class("played-row").children(...Summary(h, session)),
            h.ol.children(...session.entries.map((entry) => Song(h, entry))),
            album ? h.a.class("played-album").attr("href", album).children("Open album") : null,
          )
        : href
          ? h.a
              .class("played-row")
              .attr("href", href)
              .children(...Summary(h, session))
          : h.div.class("played-row").children(...Summary(h, session)),
      h.div
        .class("played-actions")
        .children(
          many ? null : RowPlay(h, { url: safeLink(first.href), title: first.title, playback }),
          playback && albumUrl
            ? QueueButton(h, { url: albumUrl, title: first.album, playback, class: "row-queue" })
            : null,
        ),
    );
});

export const PlayedRail = Room.fragment(
  (h, input: { m: typeof Model.Type; rows: ReadonlyArray<RecentRow> }) => {
    const { m, rows } = input;
    const page = m.listening;
    return h.section
      .class("played-rail")
      .attr("aria-labelledby", "played-title")
      .attr("tabindex", "0")
      .children(
        h.div
          .class("wall-head")
          .children(
            h.h2.id("played-title").children("Just played"),
            h.a.class("button").attr("href", homeListHref("played")).children("See all"),
          ),
        ListeningStatus(h, m),
        m.listeningLoading && !page
          ? Notice(h, { state: "loading", text: "Loading plays…" })
          : null,
        page && !rows.length && !m.listeningLoading
          ? Notice(h, { state: "empty", text: "No plays recorded yet." })
          : null,
        ...sessionsOf(rows).map((day) =>
          h.div.class("played-day").children(
            h.h3.children(day.label),
            h.ol.children(
              ...day.blocks.map((block) =>
                block.type === "session"
                  ? Item(h, { session: block, m })
                  : h.li
                      .class("played-note")
                      .key(block.key)
                      .children(
                        h.h4.children(block.label),
                        block.note ? h.p.children(block.note) : null,
                      ),
              ),
            ),
          ),
        ),
        page?.nextCursor && rows.length
          ? ShowMore(h, {
              label: "Show earlier",
              loading: m.listeningLoading,
              disabled: m.listeningLoading || m.listeningError,
              send: Message.MoreListening(),
            })
          : null,
      );
  },
);
