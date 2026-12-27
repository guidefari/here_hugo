import { Room } from "./room";
import { listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningRank } from "../../../packages/spotify-api/listening";
import { artFor } from "./listening-art";
import { pickArt } from "./cover-url";
import type { RecentEntry, RecentHeading, RecentRow } from "./recent-feed";
import { ReminderAction } from "./ReminderAction";
import { albumHref } from "./route";
import { CoverTile, TileGrid } from "./CoverTile";
import { count } from "./counts";
import { Divider } from "./PageSection";
import { ArtistCredit } from "./ArtistCredit";
import { albumCreditHref, isSpotifySample, namesFor } from "./credit-links";
import { remindersEnabled } from "./data";
import { LogRow } from "./LogRow";
import type { LogRowInput } from "./LogRow";
import type { OwnerPlayback } from "./OwnerPlayerControls";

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
  label: row.label,
  source: row.source,
  tag: row.batch ? "in-batch" : null,
  time: row.batch
    ? null
    : row.playedAt !== null
      ? { kind: "at", at: row.playedAt, clock: format }
      : row.heard
        ? { kind: "heard", at: row.heard.at, until: row.heard.until, clock: format }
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

const dayTones = ["1", "2", "3", "4"];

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
      playback: OwnerPlayback;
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
        return LogRow(
          h,
          feedRow(row, `${input.scope}-${i}`, input.commaNames, input.format),
          input.playback,
        );
      }),
    );
  },
);

export const RecentList = Room.fragment(
  (h, rows: ReadonlyArray<RecentRow>, commaNames: ReadonlyArray<string>, playback: OwnerPlayback) =>
    h.section
      .class("log-block just-played")
      .attr("aria-labelledby", "just-played")
      .children(
        h.h2.id("just-played").class("visually-hidden").children("Just played"),
        LogList(h, { rows, scope: "recent", commaNames, playback }),
      ),
);

export const albumHeard = (album: { readonly plays: number; readonly listens?: number }) =>
  album.listens ? count(album.listens, "listen") : count(album.plays, "song play");

export const byHeard = (
  a: { readonly plays: number; readonly listens?: number },
  b: { readonly plays: number; readonly listens?: number },
) => (b.listens ?? 0) - (a.listens ?? 0) || b.plays - a.plays;

export const albumTiles = Room.fragment(
  (
    h,
    input: {
      items: ReadonlyArray<Rank>;
      artwork: Artwork;
      commaNames: ReadonlyArray<string>;
      layout?: "wall" | "rack" | "feature";
      playback?: OwnerPlayback;
    },
  ) => {
    const { items, artwork, commaNames, layout = "wall", playback = null } = input;
    return items.map((entry, index) => {
      const title = entry.title || "Untitled";
      const internal = albumHref(entry.albumRef) ?? albumCreditHref(entry.detail, entry.title);
      return CoverTile(h, {
        key: `${entry.sample}:${entry.title}:${entry.detail}`,
        title,
        href: internal ?? listeningLink(entry.uri),
        external: !internal,
        art: pickArt(artFor(artwork, entry.sample), entry.albumRef, entry.sample),
        slot: layout === "rack" ? "rack" : layout === "feature" && index === 0 ? "behind" : "tile",
        credit: ArtistCredit(
          h,
          entry.detail,
          entry.artistRefs,
          namesFor(isSpotifySample(entry.sample), commaNames),
        ),
        rank: layout === "wall" ? index + 1 : null,
        playback,
        meta: albumHeard(entry),
        extra:
          remindersEnabled && layout === "wall"
            ? ReminderAction(h, { kind: "album", title: entry.title }, true)
            : null,
      });
    });
  },
);

export const AlbumGrid = Room.fragment((h, input: Parameters<typeof albumTiles>[1]) =>
  TileGrid(h, albumTiles(h, input), input.layout ?? "wall"),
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
      href: entry.url ?? link,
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
      playback: OwnerPlayback;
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
              LogRow(h, row, input.playback),
            ),
          ),
      ),
);
