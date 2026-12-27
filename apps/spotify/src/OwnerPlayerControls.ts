import { icons } from "./icons";
import { spotifyTargetFromUrl } from "../shared/owner-player";
import type { PlayerErrorCode } from "../shared/owner-player";
import { Icon, Message, Room } from "./room";
import type { Model } from "./room";

export const errorText: Record<PlayerErrorCode, string> = {
  no_active_device: "Open Spotify on a device, then try again.",
  restricted: "Spotify restricted playback on this device.",
  cooldown: "Spotify asked us to pause playback requests briefly.",
  reconsent_required: "Spotify playback permission is needed before playing from here.",
  unavailable: "Spotify playback control is temporarily unavailable.",
  invalid: "That playback request wasn’t valid.",
  denied: "Sign in as the owner to control playback.",
};

export type OwnerPlayback = { readonly ready: boolean } | null;

export const ownerPlayback = (m: typeof Model.Type): OwnerPlayback =>
  m.ownerMode ? { ready: m.ownerPlayer?.controlReady === true && !m.ownerPlayerBusy } : null;

export const RowPlay = Room.fragment(
  (h, input: { url: string | null; title: string; playback: OwnerPlayback }) => {
    const { url, title, playback } = input;
    if (!playback || !spotifyTargetFromUrl(url)?.uri) {
      return null;
    }
    return h.button
      .class("log-play")
      .attr("type", "button")
      .attr("aria-label", `Play ${title}`)
      .attr("aria-disabled", playback.ready ? undefined : "true")
      .on("click", Message.OwnerPlay({ url }))
      .children(Icon(h, icons.play));
  },
);

export const QueueButton = Room.fragment(
  (h, input: { url: string; title: string; playback: NonNullable<OwnerPlayback>; class: string }) =>
    h.button
      .class(input.class)
      .attr("type", "button")
      .attr("title", "Add to queue")
      .attr("aria-label", `Add ${input.title} to queue`)
      .attr("aria-disabled", input.playback.ready ? undefined : "true")
      .on("click", Message.OwnerQueue({ url: input.url, title: input.title }))
      .children(Icon(h, icons.queue)),
);

export const OwnerPlayButton = Room.fragment(
  (h, input: { url: string | null | undefined; m: typeof Model.Type; label?: string }) => {
    const { url, m, label = "Play" } = input;
    const playback = ownerPlayback(m);
    if (!playback || !spotifyTargetFromUrl(url)) {
      return null;
    }
    return h.button
      .class("button owner-play")
      .attr("type", "button")
      .attr("aria-disabled", playback.ready ? undefined : "true")
      .on("click", Message.OwnerPlay({ url: url ?? null }))
      .children(label);
  },
);

export const NowTransport = Room.fragment((h, m: typeof Model.Type) => {
  if (!m.ownerMode) {
    return null;
  }
  if (m.ownerPlayerStatus === "denied") {
    return h.div
      .class("now-transport")
      .children(h.a.class("button").attr("href", "/api/owner/player").children("Sign in as owner"));
  }
  if (m.ownerPlayer && !m.ownerPlayer.controlReady) {
    return h.p
      .class("now-transport-note")
      .attr("role", "status")
      .children(errorText.reconsent_required);
  }
  if (!m.ownerPlayer?.controlReady) {
    return null;
  }
  const playing = m.ownerPlayer.isPlaying;
  const busy = m.ownerPlayerBusy;
  const devices = m.ownerPlayer.devices;
  const activeId = m.ownerPlayer.deviceId ?? "";
  return h.div.class("now-transport").children(
    h.div
      .class("now-transport-buttons")
      .attr("role", "group")
      .attr("aria-label", "Spotify playback controls")
      .children(
        h.button
          .class("button")
          .attr("type", "button")
          .disabled(busy)
          .on("click", Message.OwnerPrevious())
          .children("Previous"),
        h.button
          .class("button")
          .attr("type", "button")
          .disabled(busy)
          .on("click", playing ? Message.OwnerPause() : Message.OwnerPlay({ url: null }))
          .children(playing ? "Pause" : "Play"),
        h.button
          .class("button")
          .attr("type", "button")
          .disabled(busy)
          .on("click", Message.OwnerNext())
          .children("Next"),
      ),
    devices.length
      ? h.select
          .class("now-device-select")
          .attr("aria-label", "Spotify device")
          .disabled(busy)
          .value(activeId)
          .on("change", ({ value }) => Message.OwnerTransfer({ deviceId: value }))
          .children(
            ...devices.map((device) =>
              h.option
                .key(device.id)
                .attr("value", device.id)
                .children(`${device.name} (${device.type})`),
            ),
          )
      : null,
    m.ownerPlayerError
      ? h.p
          .class("now-transport-note")
          .attr("role", "status")
          .children(errorText[m.ownerPlayerError])
      : null,
  );
});

export const OwnerModeToggle = Room.fragment((h, m: typeof Model.Type) =>
  h.div.class("about-owner").children(
    h.button
      .class("button")
      .attr("type", "button")
      .on("click", Message.ToggledOwnerMode())
      .children(m.ownerMode ? "Disable owner controls" : "Enable owner controls"),
    m.ownerMode && m.ownerPlayerStatus === "denied"
      ? h.a.class("button").attr("href", "/api/owner/player").children("Sign in as owner")
      : null,
  ),
);
