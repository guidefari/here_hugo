import { CoverTile, TileGrid } from "./CoverTile";
import { count, meta } from "./counts";
import { Notice, ShowMore } from "./Notice";
import { PageHeader } from "./PageHeader";
import { date, Message, Room, number } from "./room";
import type { Model } from "./room";
import { publicInitial, tagName } from "./playlists";
import { PlaylistFilters } from "./PlaylistFilters";
import type { Sound } from "../../../packages/spotify-api/playlist-enrichment";
import type { Playlist } from "./playlists";
import { LibraryTags, TagAttribution } from "./LibraryTags";
import { ownerPlayback } from "./OwnerPlayerControls";
import { ReminderAction } from "./ReminderAction";
import { remindersEnabled } from "./data";

function soundLabels(p: typeof Playlist.Type) {
  return p.sounds?.length
    ? p.sounds.slice(0, 3).map((s) => s.label)
    : [tagName("genre", p.genre ?? "")];
}
const SoundEvidence = Room.fragment(
  (h, input: { sounds: ReadonlyArray<typeof Sound.Type>; title: string }) => {
    const { sounds } = input;
    const recording = sounds.find((s) => s.basis === "recording-associated");
    const release = sounds.find((s) => s.basis === "release-group");
    const artist = sounds.find((s) => s.basis === "artist-associated");
    let label = "Curator-declared sounds";
    if (recording) {
      label = "Recording-associated sounds";
    } else if (release) {
      label = "Release-associated sounds";
    } else if (artist) {
      label = "Artist-associated sounds";
    }
    const url = (recording ?? release ?? artist)?.sources[0];
    return url
      ? h.a
          .class("sound-evidence")
          .attr("href", url)
          .attr("target", "_blank")
          .attr("rel", "noreferrer")
          .attr("title", label)
          .attr("aria-label", `${label}: source for ${input.title}`)
          .children("Source")
      : h.span.class("sound-evidence").children(label);
  },
);

export { featured } from "./playlists";
export const PublicShelf = Room.fragment((h, m: typeof Model.Type) => {
  const c = m.catalogue;
  const playlists = c?.playlists ?? [];
  const local = c?.editable;
  const visible = new Set(c?.hidden ?? []);
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home picks")
    .children(
      PageHeader(h, { title: "Playlists" }),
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
              ? `${number(c.matched)} of ${number(c.total)} playlists, as of ${date(c.capturedAt)}${m.catalogueLoading ? " · Loading…" : ""}`
              : "Loading playlists…",
          ),
        h.button
          .disabled(m.catalogueBusy)
          .on("click", Message.ChangedPublicFilter({ filter: publicInitial }))
          .children("Reset filters"),
      ),
      h.div.attr("aria-busy", m.catalogueLoading ? "true" : "false").children(
        TileGrid(
          h,
          playlists.map((p) =>
            CoverTile(h, {
              key: p.id,
              title: p.title,
              href: p.url,
              external: true,
              art: p.artwork,
              playback: ownerPlayback(m),
              credit: meta(p.own ? "Guidefari" : p.owner, count(p.tracks, "track")),
              meta: p.tags?.overridden
                ? (tagName("mood", p.mood ?? "") ?? null)
                : meta(...soundLabels(p), tagName("mood", p.mood ?? "")) ||
                  (p.tagStatus === "empty" ? "Empty playlist" : "Needs genre evidence"),
              extra: [
                p.sounds?.length && !p.tags?.overridden
                  ? SoundEvidence(h, { sounds: p.sounds.slice(0, 3), title: p.title })
                  : null,
                p.tags
                  ? LibraryTags(h, {
                      state: p.tags,
                      scope: `playlist-${p.id}`,
                      owner: m.ownerMode,
                      editor: m.tagEditor ?? null,
                    })
                  : null,
                remindersEnabled
                  ? ReminderAction(h, { kind: "playlist", title: p.title, url: p.url }, true)
                  : null,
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
              ],
            }),
          ),
        ),
      ),
      m.catalogueError
        ? Notice(h, {
            state: "failed",
            text: m.catalogueError,
            retry: Message.RetryCatalogue(),
            retryLabel: "Retry playlists",
          })
        : null,
      c?.playlists.some((p) => p.tags) ? TagAttribution(h) : null,
      !m.catalogueLoading && !m.catalogueError && c?.matched === 0
        ? Notice(h, {
            state: "empty",
            text: "No playlists match. Try another mood, sound or search.",
          })
        : null,
      c?.nextCursor
        ? ShowMore(h, {
            label: `Load more (${number(c.matched - playlists.length)} remaining)`,
            loading: m.catalogueLoading,
            disabled: m.catalogueLoading || m.catalogueBusy || !!m.catalogueError,
            auto: !m.catalogueLoading && !m.catalogueError,
            send: Message.MorePlaylists(),
          })
        : null,
      c
        ? h.p.class("picks-footnote").children(
            `Sounds combine curator declarations and release/artist associations, not audio analysis. Earlier broad mood tags remain suggestions.`,
            c.license
              ? h.span.children(
                  ` ${c.attribution ?? "MusicBrainz and Wikidata contributors"}`,
                  " · ",
                  h.a
                    .attr("href", c.license)
                    .attr("target", "_blank")
                    .attr("rel", "noreferrer")
                    .children(
                      c.license.includes("/zero/")
                        ? "Genre data: CC0"
                        : "Genre data: CC BY-NC-SA 3.0",
                    ),
                )
              : null,
          )
        : null,
    );
});
