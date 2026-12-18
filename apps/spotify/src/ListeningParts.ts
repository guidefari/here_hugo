import { Room, Cover, number } from "./room";
import { listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningArchivePage, ListeningRank } from "../../../packages/spotify-api/listening";
import { artFor, dayLabel } from "./listening-art";
import { ReminderAction } from "./ReminderAction";
import { remindersEnabled } from "./data";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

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
          link
            ? h.a
                .attr("href", link)
                .attr("target", "_blank")
                .attr("rel", "noreferrer")
                .children(label)
            : label,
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

export const RecentList = Room.fragment((h, page: typeof ListeningArchivePage.Type) => {
  let day = "";
  return h.ol.class("recent-list").children(
    ...page.recent.flatMap((play) => {
      const link = listeningLink(play.uri);
      const title = h.strong.children(play.title || "Untitled");
      const heading = dayLabel(play.playedAt, page.until);
      const divider =
        heading === day ? [] : [h.li.class("day-heading").key(`day:${heading}`).children(heading)];
      day = heading;
      return [
        ...divider,
        h.li
          .key(`${play.playedAt}:${play.uri}`)
          .children(
            Cover(h, artFor(page.artwork, play.uri), play.album || play.title),
            h.div
              .class("play-info")
              .children(
                link
                  ? h.a
                      .attr("href", link)
                      .attr("target", "_blank")
                      .attr("rel", "noreferrer")
                      .children(title)
                  : title,
                h.span.children(play.artist),
                h.span.class("play-album").children(play.album),
              ),
            h.time
              .attr("datetime", new Date(play.playedAt).toISOString())
              .children(clock.format(play.playedAt)),
            remindersEnabled
              ? ReminderAction(h, { kind: "track", title: play.title, url: link })
              : null,
          ),
      ];
    }),
  );
});
