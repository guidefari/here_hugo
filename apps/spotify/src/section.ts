import type { View } from "./route";

type ViewName = typeof View.Type;
export type SectionId = "listening" | "charts" | "history" | "library";
type Listed = Exclude<ViewName, "recording" | "album" | "artist" | "credit" | "upcoming" | "now">;

export const sectionOf: Record<ViewName, SectionId | null> = {
  recent: "listening",
  timeline: "listening",
  recording: "listening",
  album: "library",
  artist: "library",
  credit: "library",
  artists: "charts",
  albums: "charts",
  tracks: "charts",
  forgotten: "charts",
  history: "history",
  saved: "library",
  playlists: "library",
  labels: "library",
  upcoming: null,
  now: null,
};

export const sections: ReadonlyArray<{
  readonly id: SectionId;
  readonly label: string;
  readonly icon: string;
  readonly peers: boolean;
  readonly views: ReadonlyArray<{ readonly view: Listed; readonly label: string }>;
}> = [
  {
    id: "listening",
    label: "Listening",
    peers: false,
    icon: "M5 6h14M5 12h14M5 18h9",
    views: [
      { view: "recent", label: "Latest" },
      { view: "timeline", label: "By day" },
    ],
  },
  {
    id: "charts",
    label: "Charts",
    peers: true,
    icon: "M6 20V10M12 20V4M18 20v-8",
    views: [
      { view: "artists", label: "Artists" },
      { view: "albums", label: "Albums" },
      { view: "tracks", label: "Tracks" },
      { view: "forgotten", label: "Remember" },
    ],
  },
  {
    id: "history",
    label: "History",
    peers: false,
    icon: "M4 7h16v4H4zM6 11v9h12v-9M10 15h4",
    views: [{ view: "history", label: "History" }],
  },
  {
    id: "library",
    label: "Library",
    peers: true,
    icon: "M5 4v16M10 4v16M15 5l4 15",
    views: [
      { view: "saved", label: "Saved" },
      { view: "playlists", label: "Playlists" },
      { view: "labels", label: "Labels" },
    ],
  },
];

export const currentSection = (view: ViewName) =>
  sections.find((section) => section.id === sectionOf[view]) ?? null;
