import { Room } from "./room";

export const BackLink = Room.fragment((h, href: string = "#/saved") =>
  h.a.class("back-link").attr("href", href).attr("data-back", "").children("Back"),
);
