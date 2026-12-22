import { foundationsHref, isFoundationsPath } from "./foundations/map";
import { engineHref, isEnginePath } from "./m54/parts";

export type RoomId = "library" | "foundations" | "moodboard" | "wheels" | "gpu" | "engine";

export type Room = {
  readonly id: RoomId;
  readonly number: string;
  readonly name: string;
  readonly title: string;
  readonly kicker: string;
  readonly blurb: string;
  readonly href: string;
  readonly key: string;
  readonly reload: boolean;
};

export const rooms: ReadonlyArray<Room> = [
  {
    id: "library",
    number: "01",
    name: "Library",
    title: "The research library",
    kicker: "Reports",
    blurb: "Evidence, source notes, and open questions from my agents.",
    href: "/",
    key: "l",
    reload: false,
  },
  {
    id: "foundations",
    number: "02",
    name: "Foundations",
    title: "A computer science foundations map",
    kicker: "Interactive / Computer science",
    blurb:
      "Sixteen study modules in four strands, breadth beyond systems, and project questions that route through the concepts.",
    href: foundationsHref,
    key: "f",
    reload: false,
  },
  {
    id: "moodboard",
    number: "03",
    name: "Moodboard",
    title: "Judging books by their covers (jk jk)",
    kicker: "Visual / Covers",
    blurb: "An interactive cover moodboard, with palettes sampled from each jacket.",
    href: "/moodboard/",
    key: "m",
    reload: false,
  },
  {
    id: "wheels",
    number: "04",
    name: "Wheels",
    title: "All stylings at a glance.",
    kicker: "Visual / Automotive",
    blurb: "A field guide to BMW wheels. From the catalogue to the cars that wear them.",
    href: "/wheels/",
    key: "w",
    reload: false,
  },
  {
    id: "gpu",
    number: "05",
    name: "GPU lab",
    title: "The GPU lab",
    kicker: "Interactive / Graphics",
    blurb:
      "Dots, noise beams, image mosaics and a camera mirror. Hands-on experiments with WebGPU and TypeGPU.",
    href: "/gpu/",
    key: "g",
    reload: true,
  },
  {
    id: "engine",
    number: "06",
    name: "Engine",
    title: "Inside the BMW M54",
    kicker: "Interactive / Automotive",
    blurb:
      "The E46's straight six in 3D. Turn it, cut it open and take it apart, with common failures, gaskets and part numbers for each piece.",
    href: engineHref,
    key: "e",
    reload: false,
  },
];

export const elsewhere: ReadonlyArray<{ readonly name: string; readonly href: string }> = [
  { name: "RSS feed", href: "/rss.xml" },
  { name: "Main blog", href: "https://guidefari.com" },
];

export function roomFor(path: string): RoomId {
  if (isFoundationsPath(path)) {
    return "foundations";
  }
  if (path === "/moodboard" || path.startsWith("/moodboard/")) {
    return "moodboard";
  }
  if (path === "/wheels" || path.startsWith("/wheels/")) {
    return "wheels";
  }
  if (path === "/gpu" || path.startsWith("/gpu/")) {
    return "gpu";
  }
  if (isEnginePath(path)) {
    return "engine";
  }
  return "library";
}
