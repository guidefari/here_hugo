import { Room, Cover, number } from "./room";
import { listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningRank } from "../../../packages/spotify-api/listening";
import { artFor } from "./listening-art";
import { pickArt } from "./cover-url";
import type { RecentEntry, RecentHeading, RecentRow } from "./recent-feed";
import { ReminderAction } from "./ReminderAction";
import { albumHref } from "./route";
import { ArtistCredit } from "./ArtistCredit";
import { CreditName } from "./CreditName";
import { albumCreditHref, isSpotifySample, namesFor } from "./credit-links";
import { remindersEnabled } from "./data";
import { LogRow } from "./LogRow";
import type { LogRowInput } from "./LogRow";

export const noPlayTimes = "Apple Music doesn’t share play times";

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

type Rank = typeof ListeningRank.Type;
type Artwork = Readonly<Record<string, string>>;

export const feedRow = (
  row: Omit<RecentEntry, "type">,
  id: string,
  commaNames: ReadonlyArray<string>,
  format: Intl.DateTimeFormat = clock,
): LogRowInput => ({
  id,
  key: row.key,
  kind: "track",
  title: row.title,
  href: row.href,
  art: row.art,
  albumRef: row.albumRef,
  credit: row.artist,
  artistRefs: row.artistRefs,
  commaNames: namesFor(row.source === "spotify", commaNames),
  release: row.album,
  releaseHref: albumHref(row.albumRef),
  source: row.source,
  tag: row.batch ? "in-batch" : null,
  time: row.batch
    ? null
    : row.playedAt !== null
      ? { kind: "at", at: row.playedAt, clock: format }
      : row.seen
        ? { kind: "seen", after: row.seen.after, at: row.seen.at, clock: format }
        : { kind: "unknown", reason: noPlayTimes },
  lead: null,
  plays: null,
});

export const Captions = Room.fragment((h, labels: ReadonlyArray<string>) =>
  h.div
    .class("log-captions")
    .attr("aria-hidden", "true")
    .children(...labels.map((label) => h.span.children(label))),
);

export const feedCaptions = ["Title and artist", "Time"];

export const BlockCaption = Room.fragment((h, input: { title: string; note: string | null }) =>
  h.div
    .class("block-caption")
    .children(h.h2.children(input.title), input.note ? h.p.children(input.note) : null),
);

const dayTones = ["1", "2", "3", "4"];

export const Divider = Room.fragment(
  (h, input: { label: string; note: string | null; tone: string; level?: "h2" | "h3" }) =>
    h.div
      .class("divider")
      .attr("data-tone", input.tone)
      .children(
        (input.level === "h3" ? h.h3 : h.h2).children(input.label),
        input.note ? h.span.children(input.note) : null,
      ),
);

const Heading = Room.fragment((h, input: { row: RecentHeading; tone: string }) =>
  input.row.group
    ? h.li
        .class("log-group")
        .key(input.row.key)
        .children(
          h.h3.children(input.row.label),
          input.row.note ? h.p.children(input.row.note) : null,
        )
    : h.li
        .class("log-day")
        .key(input.row.key)
        .children(Divider(h, { label: input.row.label, note: input.row.note, tone: input.tone })),
);

export const LogList = Room.fragment(
  (
    h,
    input: {
      rows: ReadonlyArray<RecentRow>;
      scope: string;
      commaNames: ReadonlyArray<string>;
      format?: Intl.DateTimeFormat;
    },
  ) => {
    let day = -1;
    return h.ol.class("log-list").children(
      ...input.rows.map((row, i) => {
        if (row.type === "heading") {
          if (!row.group) {
            day += 1;
          }
          const tone = row.label === "Today" ? "5" : (dayTones[day % dayTones.length] ?? "1");
          return Heading(h, { row, tone });
        }
        return LogRow(h, feedRow(row, `${input.scope}-${i}`, input.commaNames, input.format));
      }),
    );
  },
);

export const RecentList = Room.fragment(
  (h, rows: ReadonlyArray<RecentRow>, commaNames: ReadonlyArray<string>) =>
    h.section
      .class("log-block just-played")
      .attr("aria-labelledby", "just-played")
      .children(
        h.h2.id("just-played").class("visually-hidden").children("Just played"),
        LogList(h, { rows, scope: "recent", commaNames }),
      ),
);

export const AlbumGrid = Room.fragment(
  (h, input: { items: ReadonlyArray<Rank>; artwork: Artwork; commaNames: ReadonlyArray<string> }) =>
    h.ol.class("album-grid").children(
      ...input.items.map((entry, index) =>
        h.li
          .key(`${entry.sample}:${entry.title}:${entry.detail}`)
          .class("album-tile")
          .children(
            Cover(
              h,
              pickArt(artFor(input.artwork, entry.sample), entry.albumRef, entry.sample),
              entry.title || "Untitled",
              index < 6,
            ),
            h.div.class("album-caption").children(
              h.strong.children(
                CreditName(
                  h,
                  entry.title || "Untitled",
                  albumHref(entry.albumRef) ?? albumCreditHref(entry.detail, entry.title),
                ),
              ),
              h.span.children(
                ArtistCredit(
                  h,
                  entry.detail,
                  entry.artistRefs,
                  namesFor(isSpotifySample(entry.sample), input.commaNames),
                ),
              ),
              h.span.class("album-stats").children(
                h.span
                  .class("album-rank")
                  .attr("aria-hidden", "true")
                  .children(`No. ${index + 1}`),
                h.span
                  .class("album-plays")
                  .children(`${number(entry.plays)} ${entry.plays === 1 ? "play" : "plays"}`),
              ),
            ),
            remindersEnabled
              ? ReminderAction(h, { kind: "album", title: entry.title }, true)
              : null,
          ),
      ),
    ),
);

export const rankRows = (
  items: ReadonlyArray<Rank>,
  artwork: Artwork,
  kind: "artist" | "track",
  commaNames: ReadonlyArray<string>,
): ReadonlyArray<LogRowInput> =>
  items.map((entry, index) => {
    const link = listeningLink(entry.uri);
    return {
      id: `${kind}-${index}`,
      key: `${entry.sample}:${entry.title}:${entry.detail}`,
      kind,
      title: entry.title || "Untitled",
      href: link,
      titleCredit: kind === "artist" ? entry.title : "",
      commaNames: namesFor(isSpotifySample(entry.sample), commaNames),
      art: pickArt(artFor(artwork, entry.sample), entry.albumRef, entry.sample),
      credit: entry.detail,
      artistRefs: entry.artistRefs,
      release: "",
      source: null,
      time: null,
      lead: index + 1,
      plays: { count: entry.plays, share: entry.plays / Math.max(1, items[0]?.plays ?? 1) },
      reminderUrl: kind === "track" ? link : null,
    };
  });

export const RankList = Room.fragment(
  (
    h,
    input: {
      items: ReadonlyArray<Rank>;
      artwork: Artwork;
      kind: "artist" | "track";
      commaNames: ReadonlyArray<string>;
    },
  ) =>
    h.div
      .class("log-block rank-block")
      .children(
        Captions(h, ["#", input.kind === "track" ? "Title and artist" : "Artist credit", "Plays"]),
        h.ol
          .class("log-list")
          .children(
            ...rankRows(input.items, input.artwork, input.kind, input.commaNames).map((row) =>
              LogRow(h, row),
            ),
          ),
      ),
);
