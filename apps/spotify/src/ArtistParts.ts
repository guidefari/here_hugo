import type { LibraryArtistPage } from "../shared/library-artist";
import type { LibraryCreditPage } from "../shared/library-credit";
import { CoverTile, TileGrid } from "./CoverTile";
import { count, meta } from "./counts";
import type { ArtistAlbum } from "./credit-albums";
import { isSpotifyUrl, namesFor } from "./credit-links";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import type { OwnerPlayback } from "./OwnerPlayerControls";
import { artistHref } from "./route";
import { Room } from "./room";
import { Section, ShowRest } from "./PageSection";

type History = (typeof LibraryCreditPage.Type)["history"];

const shownAlbums = 12;
const shownPlays = 5;
const shownPeople = 12;
const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

const Wall = Room.fragment((h, albums: ReadonlyArray<ArtistAlbum>, playback: OwnerPlayback) =>
  TileGrid(
    h,
    albums.map((album) => CoverTile(h, { ...album, playback })),
  ),
);

export const AlbumWall = Room.fragment(
  (
    h,
    {
      albums,
      note,
      playback,
    }: { albums: ReadonlyArray<ArtistAlbum>; note: string; playback: OwnerPlayback },
  ) =>
    albums.length
      ? Section(h, { title: "Albums", holds: "albums", note }, [
          Wall(h, albums.slice(0, shownAlbums), playback),
          albums.length > shownAlbums
            ? ShowRest(
                h,
                `Show ${count(albums.length - shownAlbums, "more album")}`,
                Wall(h, albums.slice(shownAlbums), playback),
              )
            : null,
        ])
      : null,
);

type PlaysInput = {
  readonly history: History;
  readonly commaNames: ReadonlyArray<string>;
  readonly shared: boolean;
  readonly playback: OwnerPlayback;
};

export const MostPlayed = Room.fragment(
  (h, { history, commaNames, shared, playback }: PlaysInput) => {
    if (!history.tracks.length) {
      return null;
    }
    const rows = history.tracks.map((track, index) =>
      LogRow(
        h,
        {
          id: `played-${index}`,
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
          plays: { count: track.plays, share: null },
        },
        playback,
      ),
    );
    const rest = rows.slice(shownPlays);
    return Section(
      h,
      {
        title: "Most played",
        holds: "plays",
        note: meta(
          count(history.plays, "play"),
          shared && "matched by name, which other artists share",
          history.first !== null && `first ${day.format(history.first)}`,
          history.last !== null && `last ${day.format(history.last)}`,
        ),
        class: "counted",
      },
      [
        Captions(h, ["Title and artist", "Last played"]),
        h.ol.class("log-list").children(...rows.slice(0, shownPlays)),
        rest.length
          ? ShowRest(
              h,
              `Show ${count(rest.length, "more song")}`,
              h.ol.class("log-list").children(...rest),
            )
          : null,
      ],
    );
  },
);

const People = Room.fragment((h, people: (typeof LibraryArtistPage.Type)["collaborators"]) =>
  h.ul
    .class("people")
    .children(
      ...people.map(({ ref, savedSongs }) =>
        h.li
          .key(ref.id)
          .children(
            h.a.attr("href", artistHref(ref) ?? "").children(ref.name),
            h.span.children(count(savedSongs, "song")),
          ),
      ),
    ),
);

export const Collaborators = Room.fragment(
  (h, people: (typeof LibraryArtistPage.Type)["collaborators"]) =>
    people.length
      ? Section(
          h,
          { title: "Appears with", holds: "people", note: "Shared credits on your saved songs" },
          [
            People(h, people.slice(0, shownPeople)),
            people.length > shownPeople
              ? ShowRest(
                  h,
                  `Show ${count(people.length - shownPeople, "more artist")}`,
                  People(h, people.slice(shownPeople)),
                )
              : null,
          ],
        )
      : null,
);
