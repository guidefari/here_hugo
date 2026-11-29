import { HtmlLocator as L } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { Component } from "@effect/ui";
import { describe, expect, test } from "vitest";
import { Navigate } from "../app";
import { arrive, runScene } from "../scene-fixture";
import { catalogue, mediaOf, wheelHref } from "./catalogue";

describe("wheel atlas", () => {
  test("the library links to the atlas", () => runScene("/", (s) => {
    s.expect(L.role("link", { name: "All stylings at a glance." })).toHaveAttribute("href", "/wheels/");
  }));

  test("preserves all catalogue positions and identification caveats", () => {
    expect(catalogue).toHaveLength(64);
    expect(catalogue.slice(0, 8).map((wheel) => wheel.id)).toEqual(["r1c1", "r1c2", "r1c3", "r1c4", "r1c5", "r1c6", "r1c7", "r1c8"]);
    expect(catalogue.filter((wheel) => wheel.identification === "Printed")).toHaveLength(57);
    expect(new Set(catalogue.filter((wheel) => wheel.number && wheel.identification === "Printed").map((wheel) => wheel.number)).size).toBe(55);
    expect(catalogue.filter((wheel) => wheel.identification === "Candidate" || wheel.identification === "Unresolved").map((wheel) => wheel.id))
      .toEqual(["r2c7", "r2c8", "r3c3", "r3c4", "r3c7", "r3c8"]);
    for (const wheel of catalogue.filter((entry) => !entry.number)) {
      expect(wheel.media.every((media) => media.match === "Candidate")).toBe(true);
    }
  });

  test("overview offers the chart, featured wheel, and sources", () => runScene("/wheels/", (s) => {
    s.expect(L.role("heading", { level: 1, name: "All stylings at a glance." })).toExist();
    s.expect(L.role("link", { name: "Study the CSL" })).toHaveAttribute("href", "/wheels/csl/");
    s.expect(L.role("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    s.expect(L.role("button", { name: "Sources and notes" })).toHaveAttribute("popovertarget", "atlas-sources");
  }));

  for (const wheel of catalogue) {
    test(`deep-links ${wheel.id} and marks its chart tile`, () => runScene(wheelHref(wheel), (s) => {
      s.expect(L.role("heading", { level: 1, name: wheel.name })).toExist();
      s.expect(L.role("link", { name: `${wheel.label}: ${wheel.name}` })).toHaveAttribute("aria-current", "page");
      s.expect(L.role("link", { name: "← Overview" })).toHaveAttribute("href", "/wheels/");
    }));
  }

  test("arrow keys move across rows and wrap at chart edges", () => runScene("/wheels/r1c1/", (s) => {
    for (const [key, position] of [["ArrowRight", 1], ["ArrowLeft", 0], ["ArrowDown", 8], ["ArrowUp", 0], ["ArrowUp", 56]] satisfies ReadonlyArray<readonly [string, number]>) {
      const wheel = catalogue[position];
      if (!wheel) throw new Error(`Missing wheel ${position}`);
      s.keydown(Locator.attr("class", "atlas-chart"), key).expectExact(Navigate.make({ href: wheelHref(wheel) }));
      s.resolve(Navigate, Component.noop);
      arrive(s, wheelHref(wheel));
      s.expect(L.role("heading", { level: 1, name: wheel.name })).toExist();
    }
  }));

  test("photo controls and arrow keys switch and wrap photographs", () => runScene("/wheels/r2c5/", (s) => {
    const wheel = catalogue.find((entry) => entry.id === "r2c5");
    if (!wheel) throw new Error("Style 32 missing");
    const photos = mediaOf(wheel, "OnCar");
    const onCar = L.role("button", { name: `On car, ${photos.length} photographs` });
    const closeup = L.role("button", { name: "Closeup, 1 photograph" });
    s.expect(closeup).toHaveAttribute("aria-pressed", "true");
    s.click(onCar).expect(onCar).toHaveAttribute("aria-pressed", "true");
    s.expect(Locator.text(`1 / ${photos.length}`)).toExist();
    s.expect(L.role("img", { name: `${photos[0]?.subject}. Visual match.` })).toHaveAttribute("src", photos[0]?.src ?? "");
    s.click(L.role("button", { name: "Next photograph" })).expect(Locator.text(`2 / ${photos.length}`)).toExist();
    s.keydown(Locator.attr("class", "atlas-stage"), "ArrowLeft").expect(Locator.text(`1 / ${photos.length}`)).toExist();
    s.keydown(Locator.attr("class", "atlas-stage"), "ArrowLeft").expect(Locator.text(`${photos.length} / ${photos.length}`)).toExist();
    s.click(L.role("button", { name: "View photograph 2" })).expect(Locator.text(`2 / ${photos.length}`)).toExist();
    s.click(closeup).expect(closeup).toHaveAttribute("aria-pressed", "true");
    s.expect(L.role("button", { name: "Chart crop" })).toBeAbsent();
  }));

  test("view preference survives unavailable photos on another wheel", () => runScene("/wheels/r2c5/", (s) => {
    s.click(L.role("button", { name: /^On car,/ }));
    arrive(s, "/wheels/r1c2/");
    s.expect(L.role("button", { name: /^On car,/ })).toHaveAttribute("aria-pressed", "true");
    arrive(s, "/wheels/r3c7/");
    s.expect(L.role("button", { name: /^Closeup,/ })).toHaveAttribute("aria-pressed", "true");
    s.expect(L.role("button", { name: "On car, 0 photographs" })).toBeDisabled();
    arrive(s, "/wheels/r2c5/");
    s.expect(L.role("button", { name: /^On car,/ })).toHaveAttribute("aria-pressed", "true");
  }));

  test("Escape returns to the overview", () => runScene("/wheels/r8c6/", (s) => {
    s.keydown(Locator.attr("class", "atlas-stage"), "Escape").expectExact(Navigate.make({ href: "/wheels/" })).resolve(Navigate, Component.noop);
    arrive(s, "/wheels/");
    s.expect(L.role("heading", { level: 1, name: "All stylings at a glance." })).toExist();
  }));

  test("unresolved positions disclose missing photographs", () => runScene("/wheels/r2c7/", (s) => {
    s.expect(L.role("button", { name: "Closeup, 0 photographs" })).toBeDisabled();
    s.expect(L.role("button", { name: "On car, 0 photographs" })).toBeDisabled();
    s.expect(Locator.text("No verified photograph for this position. Shown is the original chart crop, 71 × 88 px, enlarged.")).toExist();
    s.expect(Locator.text("Unnumbered, unresolved")).toExist();
  }));

  test("candidate identifications remain labelled", () => runScene("/wheels/r3c4/", (s) => {
    s.expect(Locator.text("Unnumbered, candidate only")).toExist();
    s.expect(Locator.text("Candidate", { exact: true })).toExist();
  }));

  test("unknown styles offer a way back", () => runScene("/wheels/not-a-wheel/", (s) => {
    s.expect(L.role("heading", { level: 1, name: "Style not found." })).toExist();
    s.expect(L.role("link", { name: "← Back to the overview" })).toHaveAttribute("href", "/wheels/");
  }));
});
