import { ArtistCredit } from "./ArtistCredit";
import { CoverTile, TileGrid } from "./CoverTile";
import { count } from "./counts";
import { albumHeard } from "./ListeningParts";
import { pickArt } from "./cover-url";
import { albumCreditHref, isSpotifySample, namesFor } from "./credit-links";
import { Section } from "./PageSection";
import { Room } from "./room";
import { Wall, wallShown } from "./Wall";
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
    if (!page && layout === "feature") {
      return Wall(h, { title: "On this day", class: "on-this-day", tiles: null });
    }
    if (!page || !page.years.length) {
      return null;
    }
    const headingDate = monthDayTitle.format(new Date(`2024-${page.monthDay}T00:00:00Z`));
    const tilesFor = (entry: (typeof page.years)[number]) =>
      entry.albums.slice(0, layout === "feature" ? wallShown : undefined).map((album, index) => {
        const title = album.title || "Untitled";
        return CoverTile(h, {
          key: `otd:${entry.year}:${album.sample}:${album.title}`,
          title,
          href: albumHref(album.albumRef) ?? albumCreditHref(album.detail, album.title),
          art: pickArt(null, album.albumRef, album.sample),
          slot: layout === "rack" ? "rack" : index === 0 ? "behind" : "tile",
          credit: ArtistCredit(
            h,
            album.detail,
            album.artistRefs,
            namesFor(isSpotifySample(album.sample), m.creditNames),
          ),
          meta: albumHeard(album),
        });
      });
    const [latest] = page.years;
    if (layout === "feature" && latest) {
      return Wall(h, {
        title: `On this day in ${latest.year}`,
        class: "on-this-day",
        actions: h.a
          .class("button")
          .attr("href", `#/timeline?day=${latest.day}`)
          .children("Open day"),
        tiles: tilesFor(latest),
      });
    }
    return h.div.class("on-this-day").children(
      ...page.years.map((entry) =>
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
          [TileGrid(h, tilesFor(entry), "rack")],
        ),
      ),
    );
  },
);
