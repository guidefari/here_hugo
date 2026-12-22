import { Room } from "./room";
import "./credit.css";

export const CreditName = Room.fragment((h, name: string, href: string | null) =>
  href ? h.a.attr("href", href).children(name) : name,
);
