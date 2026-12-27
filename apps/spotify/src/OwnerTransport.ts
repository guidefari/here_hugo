import { icons } from "./icons";
import { errorText } from "./OwnerPlayerControls";
import { Icon, Message, Room } from "./room";
import type { Model } from "./room";

export const OwnerTransport = Room.fragment((h, m: typeof Model.Type) => {
  if (!m.ownerMode) {
    return null;
  }
  if (m.ownerPlayerStatus === "denied") {
    return h.div
      .class("nav-transport")
      .children(h.a.attr("href", "/api/owner/player").children("Sign in to play"));
  }
  const playing = m.ownerPlayer?.isPlaying === true;
  const blocked = m.ownerPlayerBusy || !m.ownerPlayer?.controlReady;
  const button = (label: string, icon: string, message: typeof Message.Type) =>
    h.button
      .attr("type", "button")
      .attr("aria-label", label)
      .attr("aria-disabled", blocked ? "true" : undefined)
      .on("click", message)
      .children(Icon(h, icon));
  return h.div
    .class("nav-transport")
    .attr("role", "group")
    .attr("aria-label", "Spotify playback")
    .children(
      button("Previous song", icons.previous, Message.OwnerPrevious()),
      playing
        ? button("Pause", icons.paused, Message.OwnerPause())
        : button("Play", icons.play, Message.OwnerPlay({ url: null })),
      button("Next song", icons.next, Message.OwnerNext()),
    );
});

export const OwnerNotice = Room.fragment((h, m: typeof Model.Type) =>
  m.ownerMode
    ? h.div
        .class("nav-notice")
        .attr("role", "status")
        .children(
          m.ownerQueueNote && !m.ownerPlayerError
            ? h.p
                .key(m.ownerQueueNote)
                .class(m.ownerPlayerBusy ? "queue-note is-pending" : "queue-note")
                .children(m.ownerQueueNote)
            : null,
          m.ownerPlayerError
            ? h.p.children(
                m.ownerQueueNote ? `${m.ownerQueueNote} ` : "",
                errorText[m.ownerPlayerError],
                h.a.attr("href", "#/now").children("Devices"),
                h.button
                  .attr("type", "button")
                  .attr("aria-label", "Dismiss playback message")
                  .on("click", Message.DismissedOwnerError())
                  .children(Icon(h, icons.close)),
              )
            : null,
        )
    : null,
);
