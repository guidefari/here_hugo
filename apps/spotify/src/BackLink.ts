import { Room } from "./room";

export const BackLink = Room.fragment((h) =>
  h.a.class("back-link").attr("href", "#/saved").attr("data-back", "").children("Back"),
);
