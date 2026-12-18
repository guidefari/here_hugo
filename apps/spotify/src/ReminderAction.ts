import { Icon, Room } from "./room";

type Selection = {
  readonly kind: "track" | "artist" | "album" | "playlist";
  readonly title: string;
  readonly url?: string | null;
};

export const ReminderAction = Room.fragment((h, selection: Selection) =>
  h.button
    .class("remind-action")
    .attr("type", "button")
    .attr("data-remind", selection.url ?? "")
    .attr("data-kind", selection.kind)
    .attr("data-title", selection.title)
    .attr("aria-label", `Remind me to listen to ${selection.title}`)
    .attr("aria-haspopup", "dialog")
    .attr("title", "Remind me")
    .children(
      Icon(h, "M6 10a6 6 0 0 1 12 0c0 4 2 5 2 7H4c0-2 2-3 2-7M10 20a2.5 2.5 0 0 0 4 0M12 2v2"),
      h.span.children("Remind me"),
    ),
);
