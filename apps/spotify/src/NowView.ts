import { ArtistCredit } from "./ArtistCredit";
import { albumCreditHref, namesFor } from "./credit-links";
import { safeLink } from "./data";
import { heardNow, heardStatus, longestWord } from "./heard";
import { icons } from "./icons";
import { MusicLink } from "./MusicLink";
import { NowTransport } from "./OwnerPlayerControls";
import { OpenIn } from "./PageHeader";
import { recentFeed } from "./recent-feed";
import { recordingHref } from "./route";
import { Cover, Icon, Room } from "./room";
import type { Model } from "./room";
import "./now.css";

export const NowView = Room.fragment((h, m: typeof Model.Type) => {
  const heard = heardNow(m, m.listening ? recentFeed(m.listening) : []);
  const recording = recordingHref(safeLink(heard.url));
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class(`now-screen is-${heard.state}`)
    .children(
      h.div.class("now-bar").children(
        h.p
          .class("now-status")
          .attr("role", "status")
          .children(heard.state === "playing" ? h.span.class("lamp") : null, heardStatus(heard)),
        h.a
          .class("now-close")
          .attr("href", "#/recent")
          .attr("data-back", "")
          .attr("aria-label", "Close full screen")
          .attr("aria-keyshortcuts", "Escape")
          .children(Icon(h, icons.close)),
      ),
      h.div.class("now-body").children(
        Cover(h, heard.art, heard.state === "loading" ? "" : heard.album || heard.title, "screen"),
        h.div
          .class("now-text")
          .attr("aria-live", "polite")
          .children(
            h.h1
              .class(heard.title.length > 32 ? "is-long" : "")
              .style({ "--letters": String(Math.max(6, longestWord(heard.title))) })
              .children(MusicLink(h, heard.title, recording)),
            heard.artist
              ? h.p
                  .class("now-artist")
                  .children(
                    ArtistCredit(
                      h,
                      heard.artist,
                      heard.artistRefs,
                      namesFor(heard.spotify === true, m.creditNames),
                    ),
                  )
              : null,
            heard.album && heard.album !== heard.title
              ? h.p
                  .class("now-album")
                  .children(
                    MusicLink(
                      h,
                      heard.album,
                      heard.albumHref ?? albumCreditHref(heard.artist, heard.album),
                    ),
                  )
              : null,
            h.div.class("now-actions").children(NowTransport(h, m), OpenIn(h, heard.url)),
          ),
      ),
    );
});
