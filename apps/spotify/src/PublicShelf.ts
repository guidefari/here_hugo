import { Cover, Room } from "./room";

function playlist(id: string, title: string, note: string, cover: string) {
  return {
    title,
    note,
    url: `https://open.spotify.com/playlist/${id}`,
    artwork: `https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da84${cover}`,
  };
}

const picks = [
  playlist("5vhNkJdvdPCs7GhLZDJ7R5", "Ambient", "For deep work", "71cd67e526874de248366b0c"),
  playlist("1IsMOpogKs7R67Ze7r1maM", "DUB", "Bass and space", "02fddbb06117c103b234762d"),
  playlist("72tDeidmpN5wiYoUvo6CP7", "Vanilla deep", "Deep house", "e8b049e5abb8aaae1dfbf334"),
  playlist(
    "0Ma18DuACCDWAikawUddCp",
    "Electronica",
    "Weird and unbound",
    "40ef8a323196b880ebc3f9f3",
  ),
  playlist("2EUE4tuMhz9B3clCBVNMVN", "August", "Chill picks from 2020", "69ec63aaa645a1fee76cc36a"),
  playlist("2oUjkjbIhsXISnsXI7wr59", "Techno 2020", "After hours", "721e24b03de4f31c831e1385"),
];

export const featured = picks[0];

export const PublicShelf = Room.fragment((h) =>
  h.section
    .class("shelf picks")
    .attr("aria-label", "Selected playlists")
    .children(
      h.h2.children("Playlists by Guidefari"),
      h.div.class("records").children(
        ...picks.map((pick) =>
          h.a
            .key(pick.url)
            .attr("href", pick.url)
            .attr("target", "_blank")
            .attr("rel", "noreferrer")
            .attr("aria-label", `Open ${pick.title} on Spotify`)
            .children(
              Cover(h, pick.artwork, pick.title),
              h.span
                .class("caption")
                .children(h.strong.children(pick.title), h.span.children(pick.note)),
            ),
        ),
      ),
    ),
);
