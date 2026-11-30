import { HtmlLocator as L } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, test } from "vitest";
import { runScene } from "../scene-fixture";

describe("compass", () => {
  test("the slash key opens the index and search narrows it", () => runScene("/", (s) => {
    s.expect(L.role("heading", { name: "Go anywhere." })).toBeAbsent();
    s.fireDocument("keydown", { key: "/" }).expectDefaultPrevented();
    s.expect(L.role("heading", { name: "Go anywhere." })).toExist();
    s.expect(Locator.text("You are here")).toExist();
    s.type(L.label("Search rooms, reports and notes"), "docker");
    s.expect(Locator.text("1 match")).toExist();
    s.click(L.role("button", { name: "Close the index" }));
    s.expect(L.role("heading", { name: "Go anywhere." })).toBeAbsent();
  }));

  test("typing in a field does not open the index", () => runScene("/", (s) => {
    s.fireDocument("keydown", { key: "/", editable: true }).expectIgnored();
    s.expect(L.role("heading", { name: "Go anywhere." })).toBeAbsent();
  }));

  test("an #index link arrives with the index open", () => runScene("/#index", (s) => {
    s.expect(L.role("heading", { name: "Go anywhere." })).toExist();
  }));

  test("the room bar marks the room a report belongs to", () => runScene("/reports/sops/", (s) => {
    s.expect(L.role("link", { name: "Library" })).toHaveAttribute("aria-current", "true");
    s.expect(L.role("link", { name: "GPU lab" })).toHaveAttribute("target", "_top");
  }));

  test("immersive rooms carry the same compass", () => runScene("/moodboard/", (s) => {
    s.expect(L.role("link", { name: "GF Research" })).toHaveAttribute("href", "/");
    s.expect(L.role("button", { name: "Index" })).toExist();
  }));
});
