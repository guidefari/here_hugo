import { Room, Message, Cover, Icon, date, number, initial } from "./room";
import type { Model } from "./room";
import { safeLink } from "./data";
import type { Filter } from "./data";

const Feature = Room.fragment((h, m: typeof Model.Type) => {
  const items = m.page.items;
  const song = items[m.index];
  if (!song) {
    return h.div
      .class("empty")
      .children(
        m.status === "loading" ? "Finding records…" : "No matches in this selection.",
        m.status === "loading"
          ? null
          : h.button
              .on("click", Message.ChangedFilter({ filter: initial }))
              .children("Reset filters"),
      );
  }
  const link = safeLink(song.url);
  const move = (delta: number) =>
    Message.SelectedRecord({ index: (m.index + delta + items.length) % items.length });
  return h.section
    .class("feature")
    .attr("aria-label", "Selected track")
    .children(
      song.artwork ? h.img.class("wash").attr("src", song.artwork).attr("alt", "") : null,
      h.div.class("feature-inner").children(
        h.div
          .class("pressing")
          .children(
            h.div
              .class("disc")
              .children(song.artwork ? h.img.attr("src", song.artwork).attr("alt", "") : null),
            Cover(h, song.artwork, song.title),
          ),
        h.div
          .class("notes")
          .attr("aria-live", "polite")
          .children(
            h.h1.class(song.title.length > 24 ? "long" : "").children(song.title),
            h.button
              .class("artist")
              .on(
                "click",
                Message.ChangedFilter({ filter: { ...m.filter, q: song.artist, offset: 0 } }),
              )
              .children(song.artist),
            h.p.class("album").children(song.album),
            h.p
              .class("metadata")
              .children(
                `${number(song.events)} ${song.events === 1 ? "listen" : "listens"}`,
                song.hours > 0 ? ` · ${duration(song.hours)}` : "",
                ` · Last heard ${date(song.endedAt)}`,
              ),
            h.div
              .class("actions")
              .children(
                link
                  ? h.a
                      .class("open")
                      .attr("href", link)
                      .attr("target", "_blank")
                      .attr("rel", "noreferrer")
                      .children("Open in Spotify", Icon(h, "M6 18 18 6 M6 6h12v12"))
                  : null,
                items.length > 1
                  ? h.button
                      .attr("aria-label", "Previous track")
                      .on("click", move(-1))
                      .children(Icon(h, "M20 12H4m7-7-7 7 7 7"))
                  : null,
                items.length > 1
                  ? h.button
                      .attr("aria-label", "Next track")
                      .on("click", move(1))
                      .children(Icon(h, "M4 12h16m-7-7 7 7-7 7"))
                  : null,
              ),
          ),
      ),
    );
});
function duration(hours: number) {
  const minutes = Math.round(hours * 60);
  if (minutes < 1) {
    return "Under a minute";
  }
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}
export const Shelf = Room.fragment((h, m: typeof Model.Type) => {
  const f = m.filter;
  const change = (patch: Partial<typeof Filter.Type>) =>
    Message.ChangedFilter({ filter: { ...f, offset: 0, ...patch } });
  const year = m.archive?.years.find((y) => String(y.year) === f.year);
  const period = year ?? m.archive;
  const yearButton = (value: string) =>
    h.button
      .attr("aria-pressed", f.year === value ? "true" : "false")
      .on("click", change({ year: value }))
      .children(value || "All time");
  return h.main.children(
    m.status === "failed"
      ? h.div
          .class("empty")
          .children("Couldn’t load records.", h.button.on("click", change({})).children("Retry"))
      : Feature(h, m),
    h.section
      .class("shelf")
      .attr("aria-label", "Listening history")
      .children(
        h.div.class("tools").children(
          h.div.class("sort").children(
            h.button
              .attr("aria-pressed", f.sort === "top" ? "true" : "false")
              .on("click", change({ sort: "top" }))
              .children("Most played"),
            h.button
              .attr("aria-pressed", f.sort === "recent" ? "true" : "false")
              .on("click", change({ sort: "recent" }))
              .children("Recently played"),
          ),
          h.label.class("search").children(
            Icon(h, "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6"),
            h.input
              .attr("type", "search")
              .attr("maxlength", "120")
              .attr("aria-label", "Search tracks, artists or albums")
              .attr("placeholder", "Track, artist or album")
              .value(f.q)
              .on("input", ({ value }) => change({ q: value })),
          ),
          h.button
            .class("layout")
            .attr("aria-label", m.list ? "Show covers" : "Show list")
            .on("click", Message.ToggledList())
            .children(
              Icon(
                h,
                m.list
                  ? "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"
                  : "M4 6h16M4 12h16M4 18h16",
              ),
            ),
        ),
        h.div
          .class("years")
          .children(
            yearButton(""),
            ...(m.archive?.years ?? []).map((y) => yearButton(String(y.year))),
            period
              ? h.span.children(`${number(period.events)} events · ${number(period.hours)} hrs`)
              : null,
          ),
        h.div
          .class(m.list ? "records list" : "records")
          .attr("aria-busy", m.status === "loading" ? "true" : "false")
          .children(
            ...m.page.items.map((song, index) =>
              h.button
                .attr("aria-pressed", index === m.index ? "true" : "false")
                .on("click", Message.SelectedRecord({ index }))
                .children(
                  Cover(h, song.artwork, song.title),
                  h.span
                    .class("caption")
                    .children(h.strong.children(song.title), h.span.children(song.artist)),
                  h.span
                    .class("count")
                    .children(
                      f.sort === "top" ? `${number(song.events)} listens` : date(song.endedAt),
                    ),
                ),
            ),
          ),
        h.div
          .class("pager")
          .children(
            f.offset > 0
              ? h.button.on("click", change({ offset: f.offset - 24 })).children("Previous 24")
              : null,
            m.page.more
              ? h.button.on("click", change({ offset: f.offset + 24 })).children("Next 24")
              : null,
          ),
      ),
  );
});
