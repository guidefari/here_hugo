import type { LibraryCreditPage } from "../shared/library-credit";
import { LogRow } from "./LogRow";
import { Room, number } from "./room";
import { isSpotifyUrl, namesFor } from "./credit-links";

type History = (typeof LibraryCreditPage.Type)["history"];

const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

const summary = ({ plays, first, last }: History) =>
  [
    `${number(plays)} ${plays === 1 ? "play" : "plays"}`,
    first === null ? "" : `first ${day.format(first)}`,
    last === null ? "" : `last ${day.format(last)}`,
  ]
    .filter(Boolean)
    .join(" · ");

type Input = { history: History; commaNames: ReadonlyArray<string> };

const TopTracks = Room.fragment((h, { history: { tracks }, commaNames }: Input) => {
  const peak = Math.max(1, ...tracks.map((track) => track.plays));
  return h.ol.class("log-list").children(
    ...tracks.map((track, index) =>
      LogRow(h, {
        id: `credit-top-${index}`,
        key: `${track.url ?? track.title}-${index}`,
        kind: "track",
        title: track.title || "Untitled",
        href: track.url,
        art: null,
        credit: track.artist,
        commaNames: namesFor(isSpotifyUrl(track.url), commaNames),
        release: track.album,
        source: null,
        time: track.last === null ? null : { kind: "at", at: track.last, clock: day },
        lead: null,
        plays: { count: track.plays, share: track.plays / peak },
      }),
    ),
  );
});

export const CreditHistory = Room.fragment((h, { history, commaNames }: Input) =>
  h.section
    .class("artist-collection log-block counted")
    .attr("aria-label", "Listening history")
    .children(
      h.div.class("divider").attr("data-tone", "2").children(h.h2.children("Listening history")),
      h.p.children(
        history.plays ? summary(history) : "No timed Spotify plays under this exact credit.",
      ),
      h.p.class("view-note").children("Timed Spotify plays. Apple Music doesn’t share play times."),
      history.tracks.length ? TopTracks(h, { history, commaNames }) : null,
    ),
);
