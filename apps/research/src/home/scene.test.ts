import { HtmlLocator as L } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, test } from "vitest";
import reports from "../../.generated/reports.json";
import { breadth, modules, routes } from "../foundations/curriculum";
import { breadthHref, moduleHref, routeHref } from "../foundations/map";
import { catalogue, wheelHref } from "../wheels/catalogue";
import { runScene } from "../scene-fixture";

describe("exhaustive homepage", () => {
  test("links directly to every published report and source note", () =>
    runScene("/", (s) => {
      for (const report of reports) {
        s.expect(Locator.attr("href", `/reports/${report.id}/`)).toExist();
      }
    }));

  test("links to every foundations page and wheel study", () =>
    runScene("/", (s) => {
      for (const href of [
        ...modules.map(moduleHref),
        ...breadth.map(breadthHref),
        ...routes.map(routeHref),
        ...catalogue.map(wheelHref),
      ]) {
        s.expect(Locator.attr("href", href)).toExist();
      }
    }));

  test("includes the E46 board and every GPU experiment with document navigation", () =>
    runScene("/", (s) => {
      s.expect(L.role("link", { name: "E46 reference board" })).toHaveAttribute("href", "/e46/");
      for (const scene of ["random-dots", "noise-beams", "image-mosaic", "mosaic-mirror"]) {
        s.expect(Locator.attr("href", `/gpu/scenes/${scene}`)).toHaveAttribute("target", "_top");
      }
    }));

  test("finds source notes without opening their parent report", () =>
    runScene("/", (s) => {
      s.type(L.label("Find a report or note"), "jsr");
      s.expect(Locator.attr("href", "/reports/cloudflare-npm/sources/jsr-architecture/")).toExist();
      s.expect(Locator.attr("href", "/reports/sops/")).toBeAbsent();
    }));
});
