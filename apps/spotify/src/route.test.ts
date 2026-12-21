import { expect, it } from "vitest";
import { knownRoute, monthLabel, monthsSince, parseRoute, routeHref } from "./route";

const now = new Date(2026, 11, 18, 12);

it("parses deep links and falls back to recent plays in the current month", () => {
  expect(parseRoute("", now)).toEqual({ view: "recent", month: "2026-12" });
  expect(parseRoute("#/albums?month=2026-10", now)).toEqual({ view: "albums", month: "2026-10" });
  expect(parseRoute("#/playlists", now)).toEqual({ view: "playlists", month: "2026-12" });
  expect(parseRoute("#/saved", now)).toEqual({ view: "saved", month: "2026-12" });
  expect(parseRoute("#/upcoming", now).view).toBe("upcoming");
  expect(parseRoute("#/nonsense?month=2026-13", now)).toEqual({ view: "recent", month: "2026-12" });
});

it("round-trips entity routes and keeps other views month-free", () => {
  expect(routeHref("tracks", "2026-11")).toBe("#/tracks?month=2026-11");
  expect(routeHref("recent", "2026-11")).toBe("#/recent");
  expect(parseRoute(routeHref("artists", "2026-11"), now)).toEqual({
    view: "artists",
    month: "2026-11",
  });
});

it("lists every month from the first observed play to now, newest first", () => {
  expect(monthsSince(new Date(2026, 9, 5).getTime(), now)).toEqual([
    "2026-12",
    "2026-11",
    "2026-10",
  ]);
  expect(monthsSince(null, now)).toEqual(["2026-12"]);
  expect(monthLabel("2026-12")).toBe("December 2026");
});

it("reaches imported history more than 60 months back", () => {
  const months = monthsSince(new Date(2012, 3, 5).getTime(), now);
  expect(months).toHaveLength(177);
  expect(months.at(-1)).toBe("2012-04");
  expect(routeHref("albums", months.at(-1) ?? "")).toBe("#/albums?month=2012-04");
});

it("tells known routes from unknown ones and keeps short month names three letters", () => {
  expect(knownRoute("")).toBe(true);
  expect(knownRoute("#/")).toBe(true);
  expect(knownRoute("#/labels?name=Warp")).toBe(true);
  expect(knownRoute("#/nonsense")).toBe(false);
  expect(monthLabel("2026-09", "short")).toBe("Sep");
  expect(monthLabel("2026-06", "short")).toBe("Jun");
});
