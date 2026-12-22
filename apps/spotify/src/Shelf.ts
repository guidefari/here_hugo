import { Room, Message, Cover, Icon, date, number, initial } from "./room";
import type { Model } from "./room";
import { coverUrl, pickArt } from "./cover-url";
import { safeLink } from "./data";
import { ArtistCredit } from "./ArtistCredit";
import { CreditName } from "./CreditName";
import { albumCreditHref } from "./credit-links";
import type { Filter } from "./data";

const Feature = Room.fragment((h, m: typeof Model.Type) => {
  const items = m.page.items;
  const song = items[m.index];
  if (!song) {
    const failed = m.status === "failed";
    const labels = {
      loading: "Finding records…",
      ready: "No matches in this selection.",
      failed: "Couldn’t load records.",
    };
    return h.section.class("feature").children(
      h.div
        .class("feature-inner")
        .attr("aria-hidden", "true")
        .children(h.div.class("pressing"), h.div.class("notes")),
      h.div
        .class("empty")
        .attr("role", "status")
        .children(
          labels[m.status],
          m.status === "loading"
            ? null
            : h.button
                .on("click", Message.ChangedFilter({ filter: failed ? m.filter : initial }))
                .children(failed ? "Retry" : "Reset filters"),
        ),
    );
  }
  const link = safeLink(song.url);
  const art = pickArt(song.artwork, null, song.url);
  const wash = coverUrl(art, 640);
  const label = coverUrl(art);
  const move = (delta: number) =>
    Message.SteppedRecord({ index: (m.index + delta + items.length) % items.length });
  return h.section
    .class("feature")
    .attr("aria-label", "Selected track")
    .children(
      wash ? h.img.key(wash).class("wash").attr("src", wash).attr("alt", "") : null,
      h.div.class("feature-inner").children(
        h.div
          .class("pressing")
          .children(
            h.div
              .class("disc")
              .children(label ? h.img.key(label).attr("src", label).attr("alt", "") : null),
            Cover(h, art, song.title, true),
          ),
        h.div
          .class("notes")
          .attr("aria-live", "polite")
          .children(
            h.h1
              .class(song.title.length > 24 ? "long" : "")
              .attr("title", song.title)
              .children(song.title),
            h.div
              .class("artist artist-row")
              .attr("title", song.artist)
              .children(
                h.span
                  .class("artist-names")
                  .children(ArtistCredit(h, song.artist, undefined, m.creditNames)),
                h.button
                  .attr("type", "button")
                  .attr("aria-label", `Show tracks matching ${song.artist}`)
                  .on(
                    "click",
                    Message.ChangedFilter({ filter: { ...m.filter, q: song.artist, offset: 0 } }),
                  )
                  .children("Filter"),
              ),
            h.p
              .class("album")
              .attr("title", song.album)
              .children(CreditName(h, song.album, albumCreditHref(song.artist, song.album))),
            h.p
              .class("metadata")
              .children(
                `${number(song.events)} ${song.events === 1 ? "listen" : "listens"}`,
                song.hours > 0 ? ` · ${duration(song.hours)}` : "",
                ` · Last heard ${date(song.endedAt)}`,
              ),
            h.div.class("actions").children(
              link
                ? h.a
                    .class("open")
                    .attr("href", link)
                    .attr("target", "_blank")
                    .attr("rel", "noreferrer")
                    .children("Open in Spotify", Icon(h, "M6 18 18 6 M6 6h12v12"))
                : h.span.class("open").attr("aria-disabled", "true").children("Unavailable"),
              h.button
                .disabled(items.length < 2)
                .attr("aria-label", "Previous track")
                .on("click", move(-1))
                .children(Icon(h, "M20 12H4m7-7-7 7 7 7")),
              h.button
                .disabled(items.length < 2)
                .attr("aria-label", "Next track")
                .on("click", move(1))
                .children(Icon(h, "M4 12h16m-7-7 7 7-7 7")),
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
  const descriptions = {
    top: "Spotify tracks ranked by play count. Partial plays count.",
    recent: "Most recent listen per track.",
    repeat:
      f.year && Number(f.year) < new Date().getFullYear()
        ? `Played twice or more in the last 30 days of ${f.year}.`
        : "Played twice or more in the past 30 days.",
    rediscover: "At least three listens in this period, none in the past year.",
  };
  const yearButton = (value: string) =>
    h.button
      .attr("aria-pressed", f.year === value ? "true" : "false")
      .on("click", change({ year: value }))
      .children(value || "All time");
  return h.main.children(
    Feature(h, m),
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
            h.button
              .attr("aria-pressed", f.sort === "repeat" ? "true" : "false")
              .on("click", change({ sort: "repeat" }))
              .children("On repeat"),
            h.button
              .attr("aria-pressed", f.sort === "rediscover" ? "true" : "false")
              .on("click", change({ sort: "rediscover" }))
              .children("Rediscover"),
          ),
          h.label.class("search").children(
            Icon(h, "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6"),
            h.input
              .disabled(m.access === "loading")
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
        h.p.class("explanation").children(descriptions[f.sort]),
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
              h.div.class("record").children(
                h.button
                  .class("record-pick")
                  .attr("type", "button")
                  .attr("aria-label", `Select ${song.title}`)
                  .attr("aria-pressed", index === m.index ? "true" : "false")
                  .on("click", Message.SelectedRecord({ index })),
                Cover(h, pickArt(song.artwork, null, song.url), song.title),
                h.span
                  .class("caption")
                  .children(
                    h.strong.children(song.title),
                    h.span
                      .class("record-credit")
                      .children(ArtistCredit(h, song.artist, undefined, m.creditNames)),
                  ),
                h.span
                  .class("count")
                  .children(
                    f.sort === "top" ? `${number(song.events)} listens` : date(song.endedAt),
                  ),
              ),
            ),
          ),
        m.page.items.length
          ? h.div.class("pager").children(
              h.button
                .disabled(!f.offset || m.status === "loading")
                .on("click", change({ offset: f.offset - 24 }))
                .children("Previous 24"),
              h.button
                .disabled(!m.page.more || m.status === "loading")
                .on("click", change({ offset: f.offset + 24 }))
                .children("Next 24"),
            )
          : null,
      ),
  );
});
