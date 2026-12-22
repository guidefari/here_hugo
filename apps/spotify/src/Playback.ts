import { ArtistCredit } from "./ArtistCredit";
import { namesFor } from "./credit-links";
import { safeLink, remindersEnabled } from "./data";
import { RowActions } from "./RowActions";
import { Room, Message, Icon } from "./room";
import type { Model } from "./room";
import { icons } from "./icons";

export const Playback = Room.fragment((h, m: typeof Model.Type) => {
  const recent = m.now?.state === "idle" ? m.now.recentApple : undefined;
  const track = m.now?.track ?? recent;
  const link = safeLink(track?.url ?? null);
  const state = m.now?.state ?? "disconnected";
  const label =
    m.checking && !m.now
      ? "Checking"
      : {
          idle: recent ? "Recent on Apple Music" : "Off air",
          playing: "On air",
          paused: "Paused",
          disconnected: "Playback unavailable",
        }[state];
  const line = track ? `${track.title} · ${track.artist}` : "";
  return h.div.class("onair").children(
    h.span
      .class(`onair-state ${state}`)
      .children(
        Icon(h, recent ? icons.recent : icons[state]),
        label,
        track && m.now?.service
          ? h.span.class("onair-service").children(` · ${m.now.service}`)
          : null,
      ),
    track
      ? h.span
          .class("onair-track")
          .attr("title", line)
          .children(
            h.span.children(
              `${track.title} · `,
              ArtistCredit(
                h,
                track.artist,
                m.now?.track?.artistRefs,
                namesFor(
                  !recent &&
                    m.now?.service !== "Apple Music" &&
                    !track.url?.startsWith("https://music.apple.com/"),
                  m.creditNames,
                ),
              ),
            ),
          )
      : null,
    track
      ? RowActions(h, {
          id: "menu-onair",
          title: track.title,
          external: link,
          remind: remindersEnabled ? { kind: "track", title: track.title, url: link } : null,
        })
      : null,
    h.button
      .class(m.checking ? "onair-refresh refreshing" : "onair-refresh")
      .attr(
        "aria-label",
        m.archive ? "Refresh playback and archive" : "Refresh playback and listening history",
      )
      .disabled(m.checking)
      .on("click", Message.ClickedRefresh())
      .children(Icon(h, icons.refresh)),
  );
});
