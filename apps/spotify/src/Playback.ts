import { safeLink, remindersEnabled } from "./data";
import { ReminderAction } from "./ReminderAction";
import { Room, Message, Cover, Icon } from "./room";
import type { Model } from "./room";
import { icons } from "./icons";

export const Playback = Room.fragment((h, m: typeof Model.Type) => {
  const recent = m.now?.state === "idle" ? m.now.recentApple : undefined;
  const track = m.now?.track ?? recent;
  const link = safeLink(track?.url ?? null);
  const state = m.now?.state ?? "disconnected";
  const label =
    m.checking && !m.now
      ? "Checking playback…"
      : {
          idle: recent ? "Recently played on Apple Music" : "Nothing playing",
          playing: "Now playing",
          paused: "Paused",
          disconnected: "Playback unavailable",
        }[state];
  return h.div.class("playback").children(
    track ? Cover(h, track.artwork, track.title) : null,
    h.div.children(
      h.span
        .class(`state ${state}`)
        .children(
          Icon(h, recent ? icons.recent : icons[state]),
          track && m.now?.service ? `${label} on ${m.now.service}` : label,
        ),
      track ? h.strong.children(`${track.title} · ${track.artist}`) : null,
    ),
    link
      ? h.a
          .attr("href", link)
          .attr("target", "_blank")
          .attr("rel", "noreferrer")
          .attr("aria-label", recent ? "Open recent track on Apple Music" : "Open current track")
          .children(Icon(h, icons.open))
      : null,
    track && remindersEnabled
      ? ReminderAction(h, { kind: "track", title: track.title, url: link })
      : null,
    h.button
      .class(m.checking ? "refreshing" : "")
      .attr(
        "aria-label",
        m.archive ? "Refresh playback and archive" : "Refresh playback and listening history",
      )
      .disabled(m.checking)
      .on("click", Message.ClickedRefresh())
      .children(Icon(h, icons.refresh)),
  );
});
