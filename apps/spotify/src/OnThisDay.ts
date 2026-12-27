import { ArtistCredit } from "./ArtistCredit";
import { CoverTile, TileGrid } from "./CoverTile";
import { count } from "./counts";
import { pickArt } from "./cover-url";
import { albumCreditHref, isSpotifySample, namesFor } from "./credit-links";
import { Section } from "./PageSection";
import { Room } from "./room";
import type { Model } from "./room";
import { albumHref } from "./route";

const monthDayTitle = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export const OnThisDay = Room.fragment(
  (h, m: typeof Model.Type, layout: "rack" | "feature" = "rack") => {
    const page = m.onThisDay;
    if (!page || !page.years.length) {
      return null;
    }
    const headingDate = monthDayTitle.format(new Date(`2024-${page.monthDay}T00:00:00Z`));
    return h.div.class("on-this-day").children(
      ...(layout === "feature" ? page.years.slice(0, 1) : page.years).map((entry) =>
        Section(
          h,
          {
            title: `On ${headingDate}, ${entry.year}`,
            holds: "albums",
            note: count(entry.plays, "play"),
            action: h.a
              .class("divider-action")
              .attr("href", `#/timeline?day=${entry.day}`)
              .children("Open day"),
          },
          [
            TileGrid(
              h,
              entry.albums.slice(0, layout === "feature" ? 7 : undefined).map((album, index) => {
                const title = album.title || "Untitled";
                const href =
                  albumHref(album.albumRef) ?? albumCreditHref(album.detail, album.title);
                return CoverTile(h, {
                  key: `otd:${entry.year}:${album.sample}:${album.title}`,
                  title,
                  href,
                  art: pickArt(null, album.albumRef, album.sample),
                  slot: layout === "rack" ? "rack" : index === 0 ? "behind" : "tile",
                  credit: ArtistCredit(
                    h,
                    album.detail,
                    album.artistRefs,
                    namesFor(isSpotifySample(album.sample), m.creditNames),
                  ),
                  meta: count(album.plays, "play"),
                });
              }),
              layout,
            ),
          ],
        ),
      ),
    );
  },
);
