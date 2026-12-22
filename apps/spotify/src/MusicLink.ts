import { Room } from "./room";

export const MusicLink = Room.fragment((h, name: string, href: string | null) =>
  href ? h.a.attr("href", href).children(name) : name,
);
