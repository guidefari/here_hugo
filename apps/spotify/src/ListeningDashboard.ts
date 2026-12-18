import { Room, Message, number } from "./room";
import type { Model } from "./room";
import { listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningRank } from "../../../packages/spotify-api/listening";

const stamp = (value: number) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const Ranking = Room.fragment(
  (h, input: { title: string; entries: ReadonlyArray<typeof ListeningRank.Type> }) =>
    h.section.class("listening-ranking").children(
      h.h2.children(input.title),
      h.ol.children(
        ...input.entries.map((entry, index) => {
          const link = listeningLink(entry.uri);
          const label = h.span
            .class("rank-label")
            .children(
              h.strong.children(entry.title || "Untitled"),
              entry.detail ? h.span.children(entry.detail) : null,
            );
          return h.li.children(
            h.span
              .class("rank-position")
              .attr("aria-hidden", "true")
              .children(String(index + 1)),
            link
              ? h.a
                  .attr("href", link)
                  .attr("target", "_blank")
                  .attr("rel", "noreferrer")
                  .children(label)
              : label,
            h.span
              .class("rank-count")
              .attr("aria-label", `${entry.plays} plays`)
              .children(number(entry.plays)),
            h.span
              .class("rank-bar")
              .attr("aria-hidden", "true")
              .style({
                width: `${(entry.plays / Math.max(1, input.entries[0]?.plays ?? 1)) * 100}%`,
              }),
          );
        }),
      ),
    ),
);

export const ListeningDashboard = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.listening;
  const health = page?.health;
  const healthy =
    health?.lastSuccessAt !== null &&
    health?.lastSuccessAt !== undefined &&
    Date.now() - health.lastSuccessAt < 900_000;
  let syncLabel = "Checking collection…";
  if (health?.lastSuccessAt) {
    syncLabel = `${healthy ? "Synced" : "Collection delayed · Last sync"} ${stamp(health.lastSuccessAt)}`;
  } else if (page) {
    syncLabel = "Waiting for the first Spotify sync";
  } else if (m.listeningError) {
    syncLabel = "Collection status unavailable";
  }
  return h.main.class("listening-home").children(
    h.div.class("listening-heading").children(
      h.div.children(
        h.h1.children("On repeat. And everything in between."),
        h.p.children("What I’m listening to, one play at a time."),
      ),
      h.div
        .class("listening-period")
        .attr("role", "group")
        .attr("aria-label", "Listening period")
        .children(
          ...(["7", "30", "90"] as const).map((days) =>
            h.button
              .attr("aria-pressed", m.listeningDays === days ? "true" : "false")
              .on("click", Message.ChangedListeningDays({ days }))
              .children(`${days} days`),
          ),
        ),
    ),
    h.div
      .class("listening-health")
      .attr("role", "status")
      .children(
        h.span.class(healthy ? "sync-status synced" : "sync-status").children(syncLabel),
        h.span.children("Spotify · Collected every five minutes"),
      ),
    page
      ? h.p
          .class("listening-summary")
          .children(
            h.strong.children(`${number(page.summary.plays)} plays`),
            ` across ${number(page.summary.artists)} artist credits, ${number(page.summary.albums)} albums and ${number(page.summary.tracks)} tracks in the last ${page.days} days.`,
          )
      : null,
    m.listeningError
      ? h.div
          .class("listening-notice")
          .attr("role", "alert")
          .children(
            h.p.children(
              page
                ? "Couldn’t update listening history. These are the last loaded results."
                : "Listening history couldn’t load.",
            ),
            h.button
              .on("click", Message.RetryListening())
              .disabled(m.listeningLoading)
              .children("Retry listening history"),
          )
      : null,
    m.listeningLoading && !page
      ? h.p
          .class("listening-loading")
          .attr("role", "status")
          .children("Loading recent plays and charts…")
      : null,
    page && page.summary.plays === 0
      ? h.div
          .class("listening-empty")
          .children(
            h.h2.children("A little quiet here."),
            h.p.children(
              "No recorded plays in this period. Try a wider window, or come back after the next Spotify sync.",
            ),
          )
      : null,
    page && page.summary.plays > 0
      ? h.div.children(
          h.div
            .class("listening-section-switch")
            .attr("role", "group")
            .attr("aria-label", "Listening view")
            .children(
              h.button
                .attr("aria-pressed", m.listeningSection === "recent" ? "true" : "false")
                .on("click", Message.ChangedListeningSection({ section: "recent" }))
                .children("Recent plays"),
              h.button
                .attr("aria-pressed", m.listeningSection === "charts" ? "true" : "false")
                .on("click", Message.ChangedListeningSection({ section: "charts" }))
                .children("Charts"),
            ),
          h.div.class(`listening-columns show-${m.listeningSection}`).children(
            h.section.class("listening-recent").children(
              h.div
                .class("listening-section-heading")
                .children(
                  h.h2.children("Recent listening"),
                  h.span.children("Play time · Your timezone"),
                ),
              h.ol.children(
                ...page.recent.map((play) => {
                  const link = listeningLink(play.uri);
                  const title = h.strong.children(play.title || "Untitled");
                  return h.li
                    .key(`${play.playedAt}:${play.uri}`)
                    .children(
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
                        .children(stamp(play.playedAt)),
                    );
                }),
              ),
              page.nextCursor
                ? h.button
                    .class("more-listening")
                    .disabled(m.listeningLoading || m.listeningError)
                    .on("click", Message.MoreListening())
                    .children(m.listeningLoading ? "Loading plays…" : "Load earlier plays")
                : h.p
                    .class("listening-end")
                    .children("You’re up to date with recorded plays in this period."),
            ),
            h.aside
              .class("listening-charts")
              .attr("aria-label", "Listening charts")
              .children(
                h.p
                  .class("chart-description")
                  .children(`Most played · Last ${page.days} days · Top 10`),
                Ranking(h, { title: "Artists", entries: page.artists }),
                Ranking(h, { title: "Albums", entries: page.albums }),
                Ranking(h, { title: "Tracks", entries: page.tracks }),
              ),
          ),
        )
      : null,
    h.footer
      .class("listening-footnote")
      .children(
        h.p.children(
          "A growing listening journal, not a lifetime total. These are Spotify’s recently played observations, not listening minutes or skip counts. Historical archives haven’t been imported.",
        ),
        h.p.children(
          "Artists use Spotify’s full artist credits. Albums are grouped by title and artist credit, so collaborations appear separately.",
        ),
        health?.coverageWarningAt
          ? h.p
              .class("coverage-warning")
              .children("Some listening may be missing after an interruption in collection.")
          : null,
      ),
  );
});
