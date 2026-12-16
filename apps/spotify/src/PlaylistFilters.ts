import { Message, Room, number } from "./room";
import type { Model } from "./room";
import { genreNames, moodNames } from "./playlists";
import type { PublicFilter } from "./playlists";

export const PlaylistFilters = Room.fragment((h, m: typeof Model.Type) => {
  const f = m.publicFilter;
  const change = (next: Partial<typeof PublicFilter.Type>) =>
    Message.ChangedPublicFilter({ filter: { ...f, ...next, limit: 48 } });
  const chips = (axis: "genre" | "mood", labels: Readonly<Record<string, string>>, all: string) =>
    h.div.class("filter-line").children(
      h.span.class("filter-label").children(axis === "genre" ? "Sound" : "Mood"),
      h.div
        .class("filter-chips")
        .attr("role", "group")
        .attr("aria-label", axis === "genre" ? "Filter by genre" : "Filter by mood")
        .children(
          ...[
            ["", all],
            ...Object.entries(labels).filter(
              ([id]) => (m.catalogue?.[axis === "genre" ? "genres" : "moods"][id] ?? 0) > 0,
            ),
            ["untagged", "Needs review"],
          ].map(([id, label]) =>
            h.button
              .key(id)
              .class("filter-chip")
              .attr("aria-pressed", f[axis] === id ? "true" : "false")
              .disabled(m.catalogueBusy)
              .on("click", change({ [axis]: id }))
              .children(
                label,
                h.span.children(
                  number(
                    id
                      ? (m.catalogue?.[axis === "genre" ? "genres" : "moods"][id] ?? 0)
                      : (m.catalogue?.total ?? 0),
                  ),
                ),
              ),
          ),
        ),
    );
  return h.div.class("playlist-filters").children(
    h.div.class("playlist-search-row").children(
      h.input
        .attr("type", "search")
        .attr("maxlength", "120")
        .attr("aria-label", "Search playlists or creators")
        .attr("placeholder", "Find a playlist or creator…")
        .value(f.q)
        .disabled(m.catalogueBusy)
        .on("input", ({ value }) => change({ q: value })),
      h.div
        .class("collection-switch")
        .attr("role", "group")
        .attr("aria-label", "Playlist collection")
        .children(
          ...["all", "mine", "followed"].map((owner) =>
            h.button
              .key(owner)
              .attr("aria-pressed", f.owner === owner ? "true" : "false")
              .disabled(m.catalogueBusy)
              .on(
                "click",
                change({ owner: owner === "mine" || owner === "followed" ? owner : "all" }),
              )
              .children({ all: "All", mine: "Mine", followed: "Following" }[owner]),
          ),
        ),
    ),
    chips("genre", m.catalogue?.genreLabels ?? genreNames, "All sounds"),
    chips("mood", moodNames, "Any mood"),
  );
});
