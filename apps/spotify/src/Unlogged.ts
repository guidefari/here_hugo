import { Room } from "./room";

export const Unlogged = Room.fragment((h, reason: string) =>
  h.span
    .class("no-time")
    .attr("title", reason)
    .children("No time", h.span.class("visually-hidden").children(`: ${reason}`)),
);
