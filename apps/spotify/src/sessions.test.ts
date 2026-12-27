import { expect, it } from "vitest";
import type { RecentEntry, RecentRow } from "./recent-feed";
import { sessionsOf } from "./sessions";

const play = (key: string, album: string): RecentEntry => ({
  type: "play",
  key,
  source: "spotify",
  title: key,
  artist: "Singer",
  album,
  href: null,
  art: null,
  playedAt: 0,
  seen: null,
  batch: null,
});
const day = (label: string): RecentRow => ({
  type: "heading",
  key: label,
  label,
  note: null,
  group: false,
});

it("folds consecutive songs from one record into a session, without crossing days", () => {
  const rows = [
    day("Today"),
    play("a", "One"),
    play("b", "One"),
    play("c", "Two"),
    play("d", "One"),
    day("Yesterday"),
    play("e", "One"),
    play("f", ""),
    play("g", ""),
  ];
  expect(
    sessionsOf(rows).map(({ label, blocks }) => [
      label,
      blocks.map((block) =>
        block.type === "session" ? block.entries.map((entry) => entry.key).join("") : block.label,
      ),
    ]),
  ).toEqual([
    ["Today", ["ab", "c", "d"]],
    ["Yesterday", ["e", "f", "g"]],
  ]);
});
