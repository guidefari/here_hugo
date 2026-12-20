import { Room, Cover, number } from "./room";
import { listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningArchivePage, ListeningRank } from "../../../packages/spotify-api/listening";
import { artFor } from "./listening-art";
import { recentFeed, sourceLabel } from "./recent-feed";
import type { RecentEntry, RecentHeading, RecentSource } from "./recent-feed";
import { ReminderAction } from "./ReminderAction";
import { remindersEnabled } from "./data";
import { recordingHref } from "./route";

export const RecordingLink = Room.fragment((h, url: string | null, title: string) => {
  const href = recordingHref(url);
  return href
    ? h.a
        .class("recording-link")
        .attr("href", href)
        .attr("aria-label", `Recording details for ${title}`)
        .children("Recording details")
    : null;
});

const clock = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

type Rank = typeof ListeningRank.Type;
type Artwork = Readonly<Record<string, string>>;

const Plays = Room.fragment((h, plays: number) =>
  h.span.class("rank-count").attr("aria-label", `${plays} plays`).children(number(plays)),
);

export const AlbumGrid = Room.fragment(
  (h, input: { items: ReadonlyArray<Rank>; artwork: Artwork }) =>
    h.ol
      .class("album-grid")
      .children(
        ...input.items.map((entry, index) =>
          h.li
            .key(`${entry.sample}:${entry.title}:${entry.detail}`)
            .children(
              Cover(h, artFor(input.artwork, entry.sample), entry.title || "Untitled", index < 6),
              h.span
                .class("album-caption")
                .children(
                  h.span.class("rank-position").children(String(index + 1)),
                  h.span
                    .class("rank-label")
                    .children(
                      h.strong.children(entry.title || "Untitled"),
                      h.span.children(entry.detail),
                    ),
                  Plays(h, entry.plays),
                ),
              remindersEnabled ? ReminderAction(h, { kind: "album", title: entry.title }) : null,
            ),
        ),
      ),
);

export const RankList = Room.fragment(
  (h, input: { items: ReadonlyArray<Rank>; artwork: Artwork; kind: "artist" | "track" }) =>
    h.ol.class("rank-list").children(
      ...input.items.map((entry, index) => {
        const link = listeningLink(entry.uri);
        const label = h.span
          .class("rank-label")
          .children(
            h.strong.children(entry.title || "Untitled"),
            entry.detail ? h.span.children(entry.detail) : null,
          );
        return h.li.key(`${entry.sample}:${entry.title}:${entry.detail}`).children(
          h.span.class("rank-position").children(String(index + 1)),
          Cover(h, artFor(input.artwork, entry.sample), entry.title || "Untitled"),
          h.div.children(
            link
              ? h.a
                  .attr("href", link)
                  .attr("target", "_blank")
                  .attr("rel", "noreferrer")
                  .children(label)
              : label,
            input.kind === "track" ? RecordingLink(h, link, entry.title) : null,
          ),
          Plays(h, entry.plays),
          remindersEnabled
            ? ReminderAction(h, {
                kind: input.kind,
                title: entry.title,
                url: input.kind === "track" ? link : null,
              })
            : null,
          h.span
            .class("rank-bar")
            .attr("aria-hidden", "true")
            .style({ width: `${(entry.plays / Math.max(1, input.items[0]?.plays ?? 1)) * 100}%` }),
        );
      }),
    ),
);

const SourceMark = Room.fragment((h, source: RecentSource) =>
  h.span.class(`source-mark source-${source}`).children(sourceLabel[source]),
);

const FeedHeading = Room.fragment((h, row: RecentHeading) =>
  h.li
    .class(row.note ? "day-heading source-heading" : "day-heading")
    .key(row.key)
    .children(h.span.children(row.label), row.note ? h.small.children(row.note) : null),
);

type FeedRow = Omit<RecentEntry, "type"> & { readonly clock?: Intl.DateTimeFormat };

export const FeedEntry = Room.fragment((h, row: FeedRow) => {
  const title = h.strong.children(row.title);
  return h.li
    .class(`feed-play from-${row.source}`)
    .key(row.key)
    .children(
      Cover(h, row.art, row.album || row.title),
      h.div
        .class("play-info")
        .children(
          row.href
            ? h.a
                .attr("href", row.href)
                .attr("target", "_blank")
                .attr("rel", "noreferrer")
                .children(title)
            : title,
          h.span.children(row.artist),
          h.span.class("play-album").children(row.album),
          RecordingLink(h, row.href, row.title),
        ),
      h.span
        .class("play-meta")
        .children(
          row.playedAt === null
            ? null
            : h.time
                .attr("datetime", new Date(row.playedAt).toISOString())
                .children((row.clock ?? clock).format(row.playedAt)),
          SourceMark(h, row.source),
        ),
      remindersEnabled
        ? ReminderAction(h, { kind: "track", title: row.title, url: row.href })
        : null,
    );
});

export const RecentList = Room.fragment((h, page: typeof ListeningArchivePage.Type) =>
  h.ol
    .class("recent-list recent-feed")
    .children(
      ...recentFeed(page).map((row) =>
        row.type === "heading" ? FeedHeading(h, row) : FeedEntry(h, row),
      ),
    ),
);
