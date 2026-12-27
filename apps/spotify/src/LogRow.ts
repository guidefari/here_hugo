import { pickArt } from "./cover-url";
import { safeLink } from "./data";
import { icons } from "./icons";
import { providerName } from "./provider";
import { sourceLabel } from "./recent-feed";
import type { RecentSource } from "./recent-feed";
import { RowActions } from "./RowActions";
import { recordingHref } from "./route";
import { count } from "./counts";
import { Cover, Icon, Room, number } from "./room";
import { Unlogged } from "./Unlogged";
import { RowPlay } from "./OwnerPlayerControls";
import type { OwnerPlayback } from "./OwnerPlayerControls";
import { ArtistCredit } from "./ArtistCredit";
import { albumCreditHref } from "./credit-links";
import type { CommaNames } from "./credit-links";
import { LibraryTags } from "./LibraryTags";
import type { TagState } from "../../../packages/spotify-api/library-tags";
import type { LibraryTagEditor } from "./library-tags-client";
import type {
  LibraryAlbumRef,
  LibraryArtistRef,
} from "../../../packages/spotify-api/saved-library";

export type RowTime =
  | { readonly kind: "at"; readonly at: number; readonly clock: Intl.DateTimeFormat }
  | { readonly kind: "saved"; readonly iso: string; readonly text: string }
  | {
      readonly kind: "seen";
      readonly after: number;
      readonly at: number;
      readonly clock: Intl.DateTimeFormat;
    }
  | {
      readonly kind: "heard";
      readonly at: number;
      readonly until: number;
      readonly clock: Intl.DateTimeFormat;
    }
  | { readonly kind: "unknown"; readonly reason: string }
  | null;

export type LogRowInput = {
  readonly id: string;
  readonly key: string;
  readonly kind: "track" | "artist" | "album" | "playlist";
  readonly title: string;
  readonly href: string | null;
  readonly titleHref?: string | null;
  readonly titleCredit?: string;
  readonly commaNames: CommaNames;
  readonly art: string | null;
  readonly albumRef?: typeof LibraryAlbumRef.Type | null | undefined;
  readonly credit: string;
  readonly artistRefs?: ReadonlyArray<typeof LibraryArtistRef.Type> | undefined;
  readonly release: string;
  readonly releaseHref?: string | null;
  readonly label?: string | undefined;
  readonly source: RecentSource | null;
  readonly time: RowTime;
  readonly lead: number | null;
  readonly plays: { readonly count: number; readonly share: number | null } | null;
  readonly reminderUrl?: string | null;
  readonly tag?: string | null;
  readonly bare?: boolean;
  readonly libraryTags?: TagState | undefined;
  readonly tagOwner?: boolean;
  readonly tagEditor?: typeof LibraryTagEditor.Type | null | undefined;
};

const SourceMark = Room.fragment((h, source: RecentSource) =>
  h.span.class(`source-mark source-${source}`).children(sourceLabel[source]),
);

const Time = Room.fragment((h, time: NonNullable<RowTime>) => {
  switch (time.kind) {
    case "at":
      return h.time
        .attr("datetime", new Date(time.at).toISOString())
        .children(time.clock.format(time.at));
    case "saved":
      return h.time
        .attr("datetime", time.iso)
        .attr("aria-label", `Saved ${time.text}`)
        .children(time.text);
    case "seen":
      return h.time
        .class("seen")
        .attr("datetime", new Date(time.at).toISOString())
        .attr(
          "title",
          `First seen in Apple Music’s recent list between ${time.clock.format(time.after)} and ${time.clock.format(time.at)}. Apple doesn’t share play times.`,
        )
        .children(`seen ${time.clock.format(time.at)}`);
    case "heard":
      return h.time
        .class("seen")
        .attr("datetime", new Date(time.at).toISOString())
        .attr(
          "title",
          `Heard playing on Spotify around ${time.clock.format(time.at)}. Exact play time was not recorded.`,
        )
        .children(`heard around ${time.clock.format(time.at)}`);
    case "unknown":
      return Unlogged(h, time.reason);
  }
});

const Plays = Room.fragment((h, plays: NonNullable<LogRowInput["plays"]>) =>
  h.span
    .class("log-count")
    .attr("aria-label", count(plays.count, "play"))
    .children(
      ...(plays.share === null
        ? [count(plays.count, "play")]
        : [
            h.span.class("log-count-number").children(number(plays.count)),
            h.span
              .class("log-count-track")
              .attr("aria-hidden", "true")
              .children(
                h.span
                  .class("log-count-bar")
                  .style({ width: `${Math.max(2, plays.share * 100)}%` }),
              ),
          ]),
    ),
);

const Title = Room.fragment(
  (
    h,
    input: {
      row: LogRowInput;
      recording: string | null;
      external: string | null;
      provider: string | null;
    },
  ) => {
    const { row, recording, external, provider } = input;
    if (row.titleCredit) {
      return h.strong
        .class("log-title")
        .children(ArtistCredit(h, row.titleCredit, undefined, row.commaNames));
    }
    const internal = recording ?? row.titleHref;
    if (internal) {
      return h.a.class("log-title").attr("href", internal).children(row.title);
    }
    if (external) {
      return h.a
        .class("log-title is-external")
        .attr("href", external)
        .attr("target", "_blank")
        .attr("rel", "noreferrer")
        .children(
          row.title,
          Icon(h, icons.open),
          h.span.class("visually-hidden").children(`Opens ${provider ?? "provider"} in a new tab`),
        );
    }
    return h.strong.class("log-title").children(row.title);
  },
);

const rowArt = (row: LogRowInput, external: string | null) =>
  row.source === "apple" || row.source === "lastfm"
    ? row.art
    : pickArt(row.art, row.albumRef, external);

export const LogRow = Room.fragment((h, row: LogRowInput, playback: OwnerPlayback) => {
  const external = safeLink(row.href);
  const recording = recordingHref(row.href);
  const provider = providerName(external);
  const title = Title(h, { row, recording, external, provider });
  return h.li
    .key(row.key)
    .class(
      `log-row${row.source ? ` from-${row.source}` : ""}${row.plays ? " has-count" : ""}${row.tag ? ` ${row.tag}` : ""}`,
    )
    .children(
      row.lead === null ? null : h.span.class("log-lead").children(String(row.lead)),
      row.bare ? null : Cover(h, rowArt(row, external), row.release || row.title, "row"),
      RowPlay(h, { url: external, title: row.title, playback }),
      h.div
        .class("log-name")
        .children(
          title,
          row.credit || row.release
            ? h.span
                .class("log-credit")
                .children(
                  row.kind === "playlist"
                    ? row.credit
                    : ArtistCredit(h, row.credit, row.artistRefs, row.commaNames),
                  row.release && (row.release !== row.title || row.releaseHref)
                    ? Release(h, row)
                    : null,
                  row.label
                    ? h.span.class("log-label").attr("title", "Record label").children(row.label)
                    : null,
                )
            : null,
        ),
      row.libraryTags
        ? LibraryTags(h, {
            state: row.libraryTags,
            scope: row.id,
            owner: row.tagOwner ?? false,
            editor: row.tagEditor ?? null,
          })
        : null,
      row.time || row.source
        ? h.span
            .class("log-time")
            .children(
              row.time ? Time(h, row.time) : null,
              row.source ? SourceMark(h, row.source) : null,
            )
        : null,
      row.plays ? Plays(h, row.plays) : null,
      RowActions(h, {
        id: row.id,
        title: row.title,
        external: recording || row.titleHref ? external : null,
        queue: { url: external, playback },
        remind: {
          kind: row.kind,
          title: row.title,
          url: row.reminderUrl === undefined ? external : row.reminderUrl,
        },
      }),
    );
});

const Release = Room.fragment((h, row: LogRowInput) => {
  const href =
    row.releaseHref ?? (row.kind === "playlist" ? null : albumCreditHref(row.credit, row.release));
  return href
    ? h.a.class("log-release").attr("href", href).children(row.release)
    : h.span.class("log-release").children(row.release);
});
