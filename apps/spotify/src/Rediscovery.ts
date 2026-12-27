import { listeningLink } from "../../../packages/spotify-api/listening";
import { ArtistCredit } from "./ArtistCredit";
import { CoverTile, TileGrid } from "./CoverTile";
import { count, meta } from "./counts";
import { pickArt } from "./cover-url";
import { albumCreditHref, isSpotifySample, namesFor } from "./credit-links";
import { LogRow } from "./LogRow";
import { ownerPlayback } from "./OwnerPlayerControls";
import { Section } from "./PageSection";
import { Room, number } from "./room";
import type { Model } from "./room";
import { albumHref } from "./route";

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export const Rediscovery = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.rediscovery;
  if (!page) {
    return null;
  }
  const playback = ownerPlayback(m);
  return h.div.class("rediscovery-shelves").children(
    page.tracks.length
      ? Section(
          h,
          {
            title: "Forgotten songs",
            holds: "plays",
            note: "Played 15 times or more, then quiet for six months",
            class: "counted",
          },
          [
            h.ol.class("log-list").children(
              ...page.tracks.map((track, index) =>
                LogRow(
                  h,
                  {
                    id: `forgotten-track-${index}`,
                    key: `ft:${track.uri}`,
                    kind: "track",
                    title: track.title || "Untitled",
                    href: listeningLink(track.uri),
                    art: pickArt(null, track.albumRef, track.uri),
                    albumRef: track.albumRef,
                    credit: track.artist,
                    artistRefs: track.artistRefs,
                    commaNames: namesFor(isSpotifySample(track.uri), m.creditNames),
                    release: track.album,
                    releaseHref: albumHref(track.albumRef),
                    source: "spotify",
                    time: {
                      kind: "saved",
                      iso: new Date(track.last).toISOString(),
                      text: `last ${shortDate.format(track.last)}`,
                    },
                    lead: null,
                    plays: { count: track.plays, share: null },
                  },
                  playback,
                ),
              ),
            ),
          ],
        )
      : null,
    page.streaks.length
      ? Section(
          h,
          {
            title: "Repeat binges",
            holds: "plays",
            note: "Your biggest single-day track obsessions",
            class: "counted",
          },
          [
            h.ol.class("log-list").children(
              ...page.streaks.map((streak, index) =>
                LogRow(
                  h,
                  {
                    id: `repeat-streak-${index}`,
                    key: `rs:${streak.day}:${streak.uri}`,
                    kind: "track",
                    title: streak.title || "Untitled",
                    href: listeningLink(streak.uri),
                    art: pickArt(null, streak.albumRef, streak.uri),
                    albumRef: streak.albumRef,
                    credit: streak.artist,
                    artistRefs: streak.artistRefs,
                    commaNames: namesFor(isSpotifySample(streak.uri), m.creditNames),
                    release: streak.album,
                    releaseHref: albumHref(streak.albumRef),
                    source: null,
                    time: {
                      kind: "saved",
                      iso: `${streak.day}T00:00:00Z`,
                      text: shortDate.format(new Date(`${streak.day}T00:00:00Z`)),
                    },
                    lead: index + 1,
                    plays: { count: streak.plays, share: null },
                  },
                  playback,
                ),
              ),
            ),
          ],
        )
      : null,
    page.eras.length
      ? Section(
          h,
          {
            title: "Listening eras",
            holds: "albums",
            note: "Each year’s defining record and most-played artist",
          },
          [
            TileGrid(
              h,
              page.eras.map((era) => {
                const href =
                  albumHref(era.albumRef) ?? albumCreditHref(era.topAlbumArtist, era.topAlbum);
                return CoverTile(h, {
                  key: `era:${era.year}`,
                  title: `${era.year} · ${era.topAlbum}`,
                  href,
                  art: pickArt(null, era.albumRef, era.sample),
                  slot: "rack",
                  playback,
                  credit: ArtistCredit(
                    h,
                    era.topArtist,
                    undefined,
                    namesFor(isSpotifySample(era.sample), m.creditNames),
                  ),
                  meta: meta(count(era.plays, "play"), era.hours > 0 && `${number(era.hours)} h`),
                });
              }),
              "rack",
            ),
          ],
        )
      : null,
  );
});
