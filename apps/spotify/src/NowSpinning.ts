import { listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningRank } from "../../../packages/spotify-api/listening";
import { safeLink } from "./data";
import { icons } from "./icons";
import { artFor } from "./listening-art";
import { pickArt } from "./cover-url";
import { providerName } from "./provider";
import type { RecentEntry, RecentRow } from "./recent-feed";
import { albumHref, recordingHref } from "./route";
import { ArtistCredit } from "./ArtistCredit";
import { CreditName } from "./CreditName";
import { albumCreditHref, isSpotifySample, namesFor } from "./credit-links";
import type { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { Cover, Icon, Room, number } from "./room";
import type { Model } from "./room";
import { stamp } from "./ListeningStatus";
import "./listening-home.css";

const hm = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

type Spin = {
  readonly state: "playing" | "paused" | "last" | "none" | "loading";
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly artistRefs?: ReadonlyArray<typeof LibraryArtistRef.Type> | undefined;
  readonly albumHref?: string | null;
  readonly spotify?: boolean;
  readonly art: string | null;
  readonly url: string | null;
  readonly service: string | null;
  readonly when: string | null;
};

const longestWord = (title: string) =>
  Math.max(0, ...title.split(/\s+/).map((word) => word.length));

const lastEntry = (rows: ReadonlyArray<RecentRow>) =>
  rows.find((row): row is RecentEntry => row.type === "play" && row.playedAt !== null) ?? null;

const spinOf = (m: typeof Model.Type, rows: ReadonlyArray<RecentRow>): Spin => {
  const now = m.now;
  if (now?.track && (now.state === "playing" || now.state === "paused")) {
    return {
      state: now.state,
      title: now.track.title,
      artist: now.track.artist,
      album: now.track.album,
      artistRefs: now.track.artistRefs,
      albumHref: albumHref(now.track.albumRef),
      spotify:
        now.service !== "Apple Music" && !now.track.url?.startsWith("https://music.apple.com/"),
      art: pickArt(now.track.artwork, now.track.albumRef, now.track.url),
      url: now.track.url,
      service: now.service ?? null,
      when: null,
    };
  }
  const last = lastEntry(rows);
  if (last && last.playedAt !== null) {
    return {
      state: "last",
      title: last.title,
      artist: last.artist,
      album: last.album,
      artistRefs: last.artistRefs,
      albumHref: albumHref(last.albumRef),
      spotify: last.source === "spotify",
      art: last.source === "spotify" ? pickArt(last.art, last.albumRef, last.href) : last.art,
      url: last.href,
      service: last.source === "lastfm" ? "Last.fm" : "Spotify",
      when: hm.format(last.playedAt),
    };
  }
  if ((!m.listening && m.listeningLoading) || (m.checking && !now)) {
    return {
      state: "loading",
      title: "Tuning in…",
      artist: "",
      album: "",
      art: null,
      url: null,
      service: null,
      when: null,
    };
  }
  return {
    state: "none",
    title: "Nothing on the deck",
    artist: "",
    album: "",
    art: null,
    url: null,
    service: null,
    when: null,
  };
};

const kicker: Record<Spin["state"], string> = {
  playing: "Now spinning",
  paused: "Paused",
  last: "Last played",
  none: "Quiet right now",
  loading: "Checking the deck",
};

const Freshness = Room.fragment((h, m: typeof Model.Type) => {
  const last = m.listening?.health.lastSuccessAt ?? null;
  if (last === null) {
    return h.p.class("stand-sync").children(m.listening ? "Waiting for the first sync" : "");
  }
  const delayed = Date.now() - last >= 900_000;
  return h.p
    .class(delayed ? "stand-sync is-delayed" : "stand-sync")
    .attr("role", "status")
    .children(delayed ? h.strong.children("Sync delayed") : null, `Log updated ${stamp(last)}`);
});

const Week = Room.fragment((h, m: typeof Model.Type) => {
  const summary = m.rotation?.summary;
  if (!summary || !summary.plays) {
    return null;
  }
  const days = m.rotation?.days ?? "7";
  const stat = (value: number, one: string, many: string) =>
    h.li.children(h.strong.children(number(value)), value === 1 ? one : many);
  return h.ul
    .class("stand-week")
    .attr("aria-label", `Last ${days} days`)
    .children(
      stat(summary.plays, "play", "plays"),
      stat(summary.artists, "artist", "artists"),
      stat(summary.albums, "album", "albums"),
      h.li.children(`in the last ${days} days`),
    );
});

export const Stand = Room.fragment(
  (h, input: { m: typeof Model.Type; rows: ReadonlyArray<RecentRow> }) => {
    const spin = spinOf(input.m, input.rows);
    const external = safeLink(spin.url);
    const recording = recordingHref(external);
    const provider = providerName(external);
    return h.section
      .class(`stand is-${spin.state}`)
      .attr("aria-labelledby", "stand-title")
      .children(
        h.div
          .class("deck")
          .children(
            h.div.class("disc").attr("aria-hidden", "true"),
            Cover(h, spin.art, spin.state === "loading" ? "" : spin.album || spin.title, true),
          ),
        h.div
          .class("stand-notes")
          .attr("aria-live", "polite")
          .children(
            h.h2
              .id("stand-title")
              .class(
                !spin.title.trim().includes(" ") && spin.title.length > 9
                  ? "stand-title is-code"
                  : "stand-title",
              )
              .style({ "--letters": String(Math.max(10, longestWord(spin.title))) })
              .children(
                spin.state === "playing"
                  ? h.span.class("lamp").attr("aria-label", "Playing now")
                  : null,
                recording ? h.a.attr("href", recording).children(spin.title) : spin.title,
              ),
            spin.artist
              ? h.p
                  .class("stand-artist")
                  .children(
                    ArtistCredit(
                      h,
                      spin.artist,
                      spin.artistRefs,
                      namesFor(spin.spotify === true, input.m.creditNames),
                    ),
                  )
              : null,
            spin.album && spin.album !== spin.title
              ? h.p
                  .class("stand-album")
                  .children(
                    CreditName(
                      h,
                      spin.album,
                      spin.albumHref ?? albumCreditHref(spin.artist, spin.album),
                    ),
                  )
              : null,
            external
              ? h.a
                  .class("button stand-open")
                  .attr("href", external)
                  .attr("target", "_blank")
                  .attr("rel", "noreferrer")
                  .children(`Open in ${provider ?? "player"}`, Icon(h, icons.open))
              : null,
            h.p
              .class("stand-meta")
              .children(
                h.strong.children(kicker[spin.state]),
                spin.when ? ` at ${spin.when}` : "",
                spin.service ? ` on ${spin.service}` : "",
              ),
            Freshness(h, input.m),
          ),
        Week(h, input.m),
      );
  },
);

const RackTitle = Room.fragment((h, album: typeof ListeningRank.Type) => {
  const title = album.title || "Untitled";
  const href = albumHref(album.albumRef) ?? albumCreditHref(album.detail, album.title);
  if (href) {
    return h.a.attr("href", href).attr("title", title).children(title);
  }
  const link = safeLink(listeningLink(album.uri));
  return link
    ? h.a
        .attr("href", link)
        .attr("title", title)
        .attr("target", "_blank")
        .attr("rel", "noreferrer")
        .children(title, h.span.class("visually-hidden").children(" (opens in a new tab)"))
    : h.strong.children(title);
});

export const Rotation = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.rotation;
  const albums = page?.albums.slice(0, 8) ?? [];
  if (!page || !albums.length) {
    return null;
  }
  return h.section
    .class("rotation")
    .attr("aria-labelledby", "rotation-title")
    .children(
      h.div
        .class("rotation-head")
        .children(
          h.h2.id("rotation-title").children("On rotation"),
          h.p.children(`Most played albums, last ${page.days} days`),
        ),
      h.ol.class("rack").children(
        ...albums.map((album, index) =>
          h.li
            .key(`${album.uri}:${album.title}`)
            .class("rack-item")
            .children(
              Cover(
                h,
                pickArt(artFor(page.artwork, album.sample), album.albumRef, album.sample),
                album.title || "Untitled",
                index < 4,
              ),
              h.div
                .class("rack-caption")
                .children(
                  RackTitle(h, album),
                  h.span.children(
                    ArtistCredit(
                      h,
                      album.detail,
                      album.artistRefs,
                      namesFor(isSpotifySample(album.sample), m.creditNames),
                    ),
                  ),
                  h.span
                    .class("rack-plays")
                    .children(`${number(album.plays)} ${album.plays === 1 ? "play" : "plays"}`),
                ),
            ),
        ),
      ),
    );
});
