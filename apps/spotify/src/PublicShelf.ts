import { Cover, Message, Room, number } from "./room";
import type { Model } from "./room";
import { publicInitial, tagName } from "./playlists";
import { PlaylistFilters } from "./PlaylistFilters";

export { featured } from "./playlists";
export const PublicShelf = Room.fragment((h, m: typeof Model.Type) => {
  const c = m.catalogue;
  const playlists = c?.playlists ?? [];
  const local = c?.editable;
  const visible = new Set(c?.hidden ?? []);
  return h.section
    .class("shelf picks")
    .attr("aria-label", "Playlist catalogue")
    .children(
      h.h2.children("The playlist shelf"),
      h.p
        .class("picks-intro")
        .children("My playlists and the ones I keep coming back to. Find a sound, or pick a mood."),
      PlaylistFilters(h, m),
      local
        ? h.div.class("catalogue-owner").children(
            h.p.children(
              c.dirty
                ? "Unpublished changes. Hidden playlists stay in your local shelf."
                : "Owner controls. Visibility applies here, not on Spotify.",
            ),
            h.button
              .class("publish-catalogue")
              .disabled(m.catalogueBusy || m.catalogueLoading)
              .on("click", Message.PublishCatalogue())
              .children(m.catalogueBusy ? "Saving…" : "Publish shelf"),
          )
        : null,
      h.div.class("picks-summary").children(
        h.p
          .attr("role", "status")
          .children(
            c
              ? `${number(c.matched)} of ${number(c.total)} playlists${m.catalogueLoading ? " · Loading…" : ""}`
              : "Loading playlists…",
          ),
        h.button
          .disabled(m.catalogueBusy)
          .on("click", Message.ChangedPublicFilter({ filter: publicInitial }))
          .children("Reset filters"),
      ),
      h.div
        .class("records")
        .attr("aria-busy", m.catalogueLoading ? "true" : "false")
        .children(
          ...playlists.map((p) =>
            h.div
              .key(p.id)
              .class("playlist-card")
              .children(
                h.a
                  .attr("href", p.url)
                  .attr("target", "_blank")
                  .attr("rel", "noreferrer")
                  .attr("aria-label", `Open ${p.title} by ${p.owner} on Spotify`)
                  .children(
                    Cover(h, p.artwork, p.title),
                    h.span
                      .class("caption")
                      .children(
                        h.strong.attr("title", p.title).children(p.title),
                        h.span
                          .attr("title", p.owner)
                          .children(
                            `${p.own ? "Guidefari" : p.owner} · ${number(p.tracks)} ${p.tracks === 1 ? "track" : "tracks"}`,
                          ),
                        h.span
                          .class("playlist-tags")
                          .children(
                            [tagName("genre", p.genre ?? ""), tagName("mood", p.mood ?? "")]
                              .filter(Boolean)
                              .join(" · ") || "Not yet tagged",
                          ),
                      ),
                  ),
                local
                  ? h.button
                      .class("playlist-visibility")
                      .attr(
                        "aria-label",
                        `${visible.has(p.id) ? "Make public" : "Hide"}: ${p.title}`,
                      )
                      .attr("aria-pressed", visible.has(p.id) ? "false" : "true")
                      .disabled(m.catalogueBusy || m.catalogueLoading)
                      .on(
                        "click",
                        Message.VisibilityChanged({ id: p.id, visible: visible.has(p.id) }),
                      )
                      .children(visible.has(p.id) ? "Hidden" : "Public")
                  : null,
              ),
          ),
        ),
      m.catalogueError
        ? h.div
            .class("catalogue-error")
            .attr("role", "alert")
            .children(
              h.p.children(m.catalogueError),
              h.button.on("click", Message.RetryCatalogue()).children("Retry playlists"),
            )
        : null,
      !m.catalogueLoading && !m.catalogueError && c?.matched === 0
        ? h.p
            .class("picks-empty")
            .children("No playlists match. Try another mood, sound or search.")
        : null,
      c?.nextCursor
        ? h.button
            .class("more-playlists")
            .attr("data-auto-load", String(!m.catalogueLoading && !m.catalogueError))
            .disabled(m.catalogueLoading || m.catalogueBusy || !!m.catalogueError)
            .on("click", Message.MorePlaylists())
            .children(
              m.catalogueLoading
                ? "Loading playlists…"
                : `Load more (${number(c.matched - playlists.length)} remaining)`,
            )
        : null,
      c
        ? h.p
            .class("picks-footnote")
            .children(
              `Snapshot ${new Date(c.capturedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}. Tags are Jev suggestions. Some playlists are intentionally mixed or still untagged.`,
            )
        : null,
    );
});
