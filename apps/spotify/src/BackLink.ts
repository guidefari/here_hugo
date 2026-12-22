import { Room } from "./room";

export const BackLink = Room.fragment((h) =>
  h.a.class("album-back").attr("href", "#/saved").attr("data-back", "").children("Back"),
);
