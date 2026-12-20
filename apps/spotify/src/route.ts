import { Schema } from "effect";

export const View = Schema.Literals([
  "recent",
  "history",
  "artists",
  "albums",
  "tracks",
  "saved",
  "playlists",
  "upcoming",
]);
export const entityViews = ["artists", "albums", "tracks"] as const;
const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const isEntityView = (view: typeof View.Type): view is (typeof entityViews)[number] =>
  view === "artists" || view === "albums" || view === "tracks";

export const monthOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

export function parseRoute(hash: string, now: Date) {
  const [path = "", query = ""] = hash.replace(/^#\/?/, "").split("?");
  const view = Schema.decodeUnknownOption(View)(path);
  const month = new URLSearchParams(query).get("month") ?? "";
  return {
    view: view._tag === "Some" ? view.value : ("recent" as const),
    month: monthPattern.test(month) ? month : monthOf(now),
  };
}

export function routeHref(view: typeof View.Type, month: string) {
  return isEntityView(view) ? `#/${view}?month=${month}` : `#/${view}`;
}

export function monthOffset(month: string) {
  const match = monthPattern.exec(month);
  return match ? -new Date(Number(match[1]), Number(match[2]) - 1, 1).getTimezoneOffset() : 0;
}

export function monthLabel(month: string, length: "short" | "long" = "long") {
  const match = monthPattern.exec(month);
  return match
    ? new Date(Number(match[1]), Number(match[2]) - 1, 1).toLocaleDateString("en-GB", {
        month: length,
        year: length === "long" ? "numeric" : undefined,
      })
    : month;
}

export function monthsSince(earliest: number | null, now: Date) {
  const start = new Date(earliest ?? now.getTime());
  const months: Array<string> = [];
  const cursor = new Date(now.getFullYear(), now.getMonth(), 1);
  while (
    cursor.getFullYear() > start.getFullYear() ||
    (cursor.getFullYear() === start.getFullYear() && cursor.getMonth() >= start.getMonth())
  ) {
    months.push(monthOf(cursor));
    cursor.setMonth(cursor.getMonth() - 1);
  }
  return months.length > 0 ? months : [monthOf(now)];
}
