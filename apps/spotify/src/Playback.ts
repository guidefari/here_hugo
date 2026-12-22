import { heardNow, heardStatus } from "./heard";
import { recentFeed } from "./recent-feed";
import { Cover, Room } from "./room";
import type { Model } from "./room";

export const Playback = Room.fragment((h, m: typeof Model.Type) => {
  const heard = heardNow(m, m.listening ? recentFeed(m.listening) : []);
  if (heard.state === "none" || heard.state === "loading") {
    return h.div.class("nav-now is-empty");
  }
  const playing = heard.state === "playing";
  return h.a
    .class(`nav-now is-${heard.state}`)
    .attr("href", "#/now")
    .attr("title", `${heard.title} · ${heard.artist}`)
    .attr(
      "aria-label",
      `${heardStatus(heard)}: ${heard.title} by ${heard.artist}. Open full screen`,
    )
    .children(
      Cover(h, heard.art, heard.album || heard.title, "nav"),
      h.span
        .class("nav-now-text")
        .children(
          h.span
            .class("nav-now-title")
            .children(playing ? h.span.class("lamp") : null, h.strong.children(heard.title)),
          h.span
            .class("nav-now-artist")
            .children(
              playing
                ? heard.artist
                : `${heardStatus({ ...heard, when: null, service: null })} · ${heard.artist}`,
            ),
        ),
    );
});
