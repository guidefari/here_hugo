import { Room, Message, Cover } from "./room";
import type { Model } from "./room";
import { RecentList } from "./ListeningParts";
import { ListeningStatus } from "./ListeningStatus";

export const RecentView = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.listening;
  return h.main.class("listening-home").children(
    h.div.class("view-heading").children(h.h1.children("Recent")),
    ListeningStatus(h, m),
    page?.apple?.songs.length
      ? h.details
          .class("apple-recent")
          .children(
            h.summary.children("Apple Music · Recently played"),
            h.p.children(
              `Checked ${new Date(page.apple.checkedAt).toLocaleString()}. Apple lists songs in order without play times.`,
            ),
            h.ol
              .class("recent-list")
              .children(
                ...page.apple.songs.map((song, i) =>
                  h.li
                    .key(`${song.id}:${i}`)
                    .children(
                      Cover(h, song.artwork, song.album || song.title),
                      h.div
                        .class("play-info")
                        .children(
                          h.a
                            .attr("href", song.url)
                            .attr("target", "_blank")
                            .attr("rel", "noreferrer")
                            .children(h.strong.children(song.title)),
                          h.span.children(song.artist),
                          h.span.class("play-album").children(song.album),
                        ),
                    ),
                ),
              ),
          )
      : null,
    m.listeningLoading && !page
      ? h.p.class("listening-loading").attr("role", "status").children("Loading plays…")
      : null,
    page && page.recent.length === 0 && !m.listeningLoading
      ? h.p.class("listening-empty").children("No plays recorded yet.")
      : null,
    page && page.recent.length > 0
      ? h.section
          .class("listening-recent")
          .attr("aria-label", "Recent plays")
          .children(
            RecentList(h, page),
            page.nextCursor
              ? h.button
                  .class("more-listening")
                  .disabled(m.listeningLoading || m.listeningError)
                  .on("click", Message.MoreListening())
                  .children(m.listeningLoading ? "Loading…" : "Load earlier plays")
              : null,
          )
      : null,
  );
});
