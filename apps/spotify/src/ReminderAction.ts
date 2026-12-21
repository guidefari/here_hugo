import { icons } from "./icons";
import { Icon, Room } from "./room";

type Selection = {
  readonly kind: "track" | "artist" | "album" | "playlist";
  readonly title: string;
  readonly url?: string | null;
};

export const ReminderAction = Room.fragment((h, selection: Selection, compact = false) =>
  h.button
    .class(compact ? "remind-action remind-icon" : "remind-action")
    .attr("type", "button")
    .attr("data-remind", selection.url ?? "")
    .attr("data-kind", selection.kind)
    .attr("data-title", selection.title)
    .attr("aria-label", `Remind me to listen to ${selection.title}`)
    .attr("aria-haspopup", "dialog")
    .attr("title", "Remind me")
    .children(Icon(h, icons.bell), compact ? null : h.span.children("Remind me")),
);
