import { Cover, Message, Room, number } from "./room";
import type { Model } from "./room";
import {
  catalogue,
  genreNames,
  moodNames,
  publicInitial,
  selectPlaylists,
  tagName,
} from "./playlists";
import type { PublicFilter } from "./playlists";

export { featured } from "./playlists";

const options = (labels: Record<string, string>, axis: "genre" | "mood") =>
  Object.entries(labels).filter(([id]) => catalogue.playlists.some((p) => p[axis] === id));

export const PublicShelf = Room.fragment((h, m: typeof Model.Type) => {
  const filter = m.publicFilter;
  const items = selectPlaylists(catalogue.playlists, filter);
  const change = (next: Partial<typeof PublicFilter.Type>) =>
    Message.ChangedPublicFilter({ filter: { ...filter, ...next, limit: 48 } });
  return h.section
    .class("shelf picks")
    .attr("aria-label", "Playlist catalogue")
    .children(
      h.h2.children("The playlist shelf"),
      h.p
        .class("picks-intro")
        .children("My playlists and the ones I keep coming back to. Find a sound, or pick a mood."),
      h.div.class("picks-tools").children(
        h.label.children(
          "Search",
          h.input
            .attr("type", "search")
            .attr("maxlength", "120")
            .attr("placeholder", "Playlist or creator")
            .value(filter.q)
            .on("input", ({ value }) => change({ q: value })),
        ),
        h.label.children(
          "Genre",
          h.select
            .value(filter.genre)
            .on("change", ({ value }) => change({ genre: value }))
            .children(
              h.option.attr("value", "").children("All genres"),
              ...options(genreNames, "genre").map(([id, label]) =>
                h.option.attr("value", id).children(label),
              ),
              h.option.attr("value", "untagged").children("Not yet tagged"),
            ),
        ),
        h.label.children(
          "Mood",
          h.select
            .value(filter.mood)
            .on("change", ({ value }) => change({ mood: value }))
            .children(
              h.option.attr("value", "").children("Any mood"),
              ...options(moodNames, "mood").map(([id, label]) =>
                h.option.attr("value", id).children(label),
              ),
              h.option.attr("value", "untagged").children("Not yet tagged"),
            ),
        ),
        h.label.children(
          "Collection",
          h.select
            .value(filter.owner)
            .on("change", ({ value }) => {
              const owner = value === "mine" || value === "followed" ? value : "all";
              return change({ owner });
            })
            .children(
              h.option.attr("value", "all").children("All playlists"),
              h.option.attr("value", "mine").children("By Guidefari"),
              h.option.attr("value", "followed").children("Following"),
            ),
        ),
      ),
      h.div
        .class("picks-summary")
        .children(
          h.p
            .attr("role", "status")
            .children(`${number(items.length)} of ${number(catalogue.playlists.length)} playlists`),
          h.button
            .on("click", Message.ChangedPublicFilter({ filter: publicInitial }))
            .children("Reset filters"),
        ),
      h.div.class("records").children(
        ...items.slice(0, filter.limit).map((p) =>
          h.a
            .key(p.id)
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
        ),
      ),
      items.length === 0
        ? h.p
            .class("picks-empty")
            .children("No playlists match. Try another mood, genre or search.")
        : null,
      items.length > filter.limit
        ? h.button
            .class("more-playlists")
            .on(
              "click",
              Message.ChangedPublicFilter({ filter: { ...filter, limit: filter.limit + 48 } }),
            )
            .children(`Show more (${number(items.length - filter.limit)} remaining)`)
        : null,
      h.p
        .class("picks-footnote")
        .children(
          `Snapshot ${new Date(catalogue.capturedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}. Mood and genre tags are Jev suggestions, not Spotify classifications. Some playlists are intentionally mixed or still untagged.`,
        ),
    );
});
