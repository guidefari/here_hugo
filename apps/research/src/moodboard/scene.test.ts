import { HtmlLocator as L } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { Component } from "@effect/ui";
import { describe, expect, test } from "vitest";
import { Navigate } from "../app";
import { arrive, runScene } from "../scene-fixture";
import { covers, paletteCss, selectedCover } from "./covers";

describe("cover moodboard", () => {
  test("the homepage links to the moodboard", () => runScene("/", (s) => {
    s.expect(L.role("link", { name: "Judging books by their covers (jk jk)" })).toHaveAttribute("href", "/moodboard/");
  }));

  test("arrow keys wrap from first to last cover and back", () => runScene("/moodboard/", (s) => {
    s.keydown(Locator.attr("class", "cover-room"), "ArrowUp").expectExact(Navigate.make({ href: "/moodboard/#cover-10" }));
    s.resolve(Navigate, Component.noop);
    arrive(s, "/moodboard/#cover-10");
    s.expect(L.role("heading", { level: 2, name: "The Origins of Efficiency" })).toExist();
    s.keydown(Locator.attr("class", "cover-room"), "ArrowRight").resolve(Navigate, Component.noop);
    arrive(s, "/moodboard/#cover-1");
    s.expect(L.role("heading", { level: 2, name: covers[0].title })).toExist();
  }));

  test("all selected covers remain available with the default palette", () => runScene("/moodboard/", (s) => {
    s.expect(L.role("heading", { level: 1, name: "Judging books by their covers (jk jk)" })).toExist();
    for (const cover of covers) {
      s.expect(L.role("link", { name: `Study ${cover.title}` })).toHaveAttribute("href", `/moodboard/#${cover.id}`);
    }
    s.expect(Locator.text("#3C4435")).toExist();
  }));

  test("URL changes restore the cover and palette", () => runScene("/moodboard/#cover-4", (s) => {
    s.expect(L.role("heading", { level: 2, name: "Stubborn Attachments" })).toExist();
    s.expect(Locator.text("#EE293B")).toExist();
    arrive(s, "/moodboard/#cover-9");
    s.expect(L.role("heading", { level: 2, name: "The Big Score" })).toExist();
    s.expect(Locator.text("#012538")).toExist();
    s.expect(L.role("link", { name: "Study The Big Score" })).toHaveAttribute("aria-current", "true");
    arrive(s, "/moodboard/#cover-4");
    s.expect(L.role("heading", { level: 2, name: "Stubborn Attachments" })).toExist();
  }));

  for (const cover of covers) {
    test(`deep-links ${cover.id}, its source, and downloadable palette`, () => runScene(`/moodboard/#${cover.id}`, (s) => {
      s.expect(L.role("heading", { level: 2, name: cover.title })).toExist();
      s.expect(L.role("link", { name: "Original cover ↗" })).toHaveAttribute("href", `https://x.com/BookNoteApp/status/2124639562773520461/photo/${cover.photo}`);
      s.expect(L.role("link", { name: "Save CSS ↓" })).toHaveAttribute("download", `${cover.id}-palette.css`);
      for (const color of cover.palette) expect(paletteCss(cover)).toContain(color.hex);
    }));
  }

  test("unknown selection falls back to the first cover", () => {
    expect(selectedCover("not-a-cover")).toBe(covers[0]);
  });
});
