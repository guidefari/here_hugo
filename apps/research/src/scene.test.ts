import { Component } from "effect/ui";
import { HtmlCommand } from "effect/ui/html";
import { HtmlLocator as L } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { describe, test } from "vitest";
import pileupHovers from "../.generated/pileup-hovers.json";
import reports from "../.generated/reports.json";
import {
  ChangedLocation,
  LoadedPileupHovers,
  LoadPileupHovers,
  Navigate,
  ScrollToAnchor,
} from "./app";
import { arrive, runScene } from "./scene-fixture";

const reportCount = reports.length;

describe("research reader", () => {
  test("GPU links bypass client-side Research routing", () =>
    runScene("/", (s) => {
      s.expect(L.role("link", { name: "The GPU lab" })).toHaveAttribute("href", "/gpu/");
      s.expect(L.role("link", { name: "The GPU lab" })).toHaveAttribute("target", "_top");
    }));

  test("lists reports and source notes and filters the whole library", () =>
    runScene("/", (s) => {
      s.expect(L.role("link", { name: "Skip to content" })).toHaveAttribute(
        "href",
        "#main-content",
      );
      s.expect(L.role("status")).toHaveText(`${reportCount} of ${reportCount} reports and notes`);
      s.expect(
        L.role("link", { name: "An edge Worker can be too far from its database" }),
      ).toHaveAttribute("href", "/reports/edge-database-round-trips/");
      s.expect(
        L.role("link", { name: "How does an Android emulator stream into a terminal?" }),
      ).toHaveAttribute("href", "/reports/android-emulator-stream/");
      s.type(L.label("Find a report or note"), "sops");
      s.expect(L.role("status")).toHaveText(`1 of ${reportCount} reports and notes`);
      s.expect(
        L.role("link", { name: "SOPS, age, and the secret's journey from Git to deployment" }),
      ).toExist();
    }));

  test("deep-links reports and their supporting notes", () =>
    runScene("/reports/cloudflare-npm/", (s) => {
      s.expect(
        L.role("heading", { level: 1, name: "Cloudflare can challenge npm beyond delivery" }),
      ).toExist();
      s.expect(Locator.text("Supporting research (23 notes)")).toExist();
      arrive(s, "/reports/cloudflare-npm/sources/jsr-architecture/");
      s.expect(
        L.role("link", { name: "Part of: Cloudflare can challenge npm beyond delivery" }),
      ).toHaveAttribute("href", "/reports/cloudflare-npm/");
    }));

  test("never exposes the report template through guessed URLs", () =>
    runScene("/reports/example/", (s) => {
      s.expect(L.role("heading", { level: 1, name: "Not on this shelf." })).toExist();
    }));

  test("reading map expands, selects a chapter, and collapses", () =>
    runScene("/reports/sops/", (s) => {
      const first = L.role("button", { name: "Reading map, chapter 1 of 9: Overview" });
      s.expect(first).toHaveAttribute("aria-expanded", "false");
      s.click(first).expect(first).toHaveAttribute("aria-expanded", "true");
      arrive(s, "/reports/sops/#why-keep-an-encrypted-file-in-git");
      s.expect(
        L.role("button", {
          name: "Reading map, chapter 4 of 9: Why keep an encrypted file in Git?",
        }),
      ).toHaveAttribute("aria-expanded", "false");
      s.expect(L.role("link", { name: "Why keep an encrypted file in Git?" })).toHaveAttribute(
        "aria-current",
        "step",
      );
      s.expect(Locator.text("Chapter 4 of 9")).toExist();
      s.expect(
        L.role("link", { name: "Next chapter: Two ways deployment tools can consume it" }),
      ).toHaveAttribute("href", "#two-ways-deployment-tools-can-consume-it");
      s.expect(
        L.role("link", { name: "Previous chapter: SOPS and age do different jobs" }),
      ).toHaveAttribute("href", "#sops-and-age-do-different-jobs");
    }));

  test("later chapters keep a compact title and the source warning", () =>
    runScene("/reports/sops/", (s) => {
      s.expect(Locator.attr("class", "report-header is-full")).toExist();
      arrive(s, "/reports/sops/#what-sops-does-not-protect");
      s.expect(Locator.attr("class", "report-header is-compact")).toExist();
      s.expect(
        L.role("heading", {
          level: 1,
          name: "SOPS, age, and the secret's journey from Git to deployment",
        }),
      ).toExist();
      s.expect(
        Locator.text(
          "Generated with AI assistance. Claims may be incomplete or out of date. Check the linked sources before relying on them.",
        ),
      ).toExist();
    }));

  test("subsection links select their chapter, including on browser back", () =>
    runScene("/reports/sops/#flux-in-a-kubernetes-cluster", (s) => {
      s.expect(
        L.role("link", { name: "Two ways deployment tools can consume it" }),
      ).toHaveAttribute("aria-current", "step");
      arrive(s, "/reports/sops/#reading-overview");
      s.expect(L.role("link", { name: "Overview" })).toHaveAttribute("aria-current", "step");
    }));

  test("arrow keys move between report chapters and respect boundaries and modifiers", () =>
    runScene("/reports/sops/", (s) => {
      s.fireDocument("keydown", { key: "ArrowLeft" }).expectIgnored();
      s.fireDocument("keydown", { key: "ArrowRight", alt: true }).expectIgnored();
      s.fireDocument("keydown", { key: "ArrowRight", shift: true }).expectIgnored();
      s.fireDocument("keydown", { key: "ArrowRight", editable: true }).expectIgnored();
      s.fireDocument("keydown", { key: "ArrowRight", modal: true }).expectIgnored();
      s.fireDocument("keydown", { key: "ArrowRight" })
        .expectDefaultPrevented()
        .expectExact(
          Navigate.make({ href: "/reports/sops/#the-gitops-problem-before-the-encryption" }),
        )
        .resolve(Navigate, Component.noop);

      arrive(s, "/reports/sops/#the-gitops-problem-before-the-encryption");
      s.fireDocument("keydown", { key: "ArrowLeft" })
        .expectDefaultPrevented()
        .expectExact(Navigate.make({ href: "/reports/sops/#reading-overview" }))
        .resolve(Navigate, Component.noop);

      const lastSlug = reports.find((entry) => entry.id === "sops")?.chapters.at(-1)?.slug;
      if (!lastSlug) {
        throw new Error("Expected sops report to have chapters");
      }
      arrive(s, `/reports/sops/#${lastSlug}`);
      s.fireDocument("keydown", { key: "ArrowRight" }).expectIgnored();
    }));

  test("switching report chapters scrolls to the top without focus fighting scroll", () =>
    runScene("/reports/sops/", (s) => {
      s.subscription(
        "location",
        ChangedLocation({
          href: "https://research.test/reports/sops/#the-gitops-problem-before-the-encryption",
        }),
      );
      s.expectExact(HtmlCommand.Focus, HtmlCommand.ScrollIntoView);
      s.resolve(HtmlCommand.Focus, { found: true });
      s.resolve(HtmlCommand.ScrollIntoView, { found: true });
    }));

  test("navigating to a subsection anchor scrolls to that anchor after the chapter opens", () =>
    runScene("/reports/sops/", (s) => {
      s.subscription(
        "location",
        ChangedLocation({
          href: "https://research.test/reports/sops/#flux-in-a-kubernetes-cluster",
        }),
      );
      s.expectExact(
        HtmlCommand.Focus,
        ScrollToAnchor.make({ anchor: "flux-in-a-kubernetes-cluster" }),
      );
      s.resolve(HtmlCommand.Focus, { found: true });
      s.resolve(ScrollToAnchor, Component.noop);
    }));

  test("footer drops the shortcut legend and keeps RSS and main blog links", () =>
    runScene("/reports/sops/", (s) => {
      s.expect(Locator.text("Keyboard shortcuts")).toBeAbsent();
      s.expect(L.role("link", { name: "Main blog" })).toHaveAttribute(
        "href",
        "https://guidefari.com",
      );
    }));

  test("pileup lab starts on the plain harness and swaps in scenario and variant code", () =>
    runScene("/reports/js-resource-pileup/#what-i-measured", (s) => {
      s.expect(L.role("button", { name: "Plain harness" })).toHaveAttribute("aria-pressed", "true");
      s.expect(Locator.text("Baseline")).toExist();
      s.click(L.role("button", { name: "Listeners" }));
      s.expect(L.role("button", { name: "Listeners" })).toHaveAttribute("aria-pressed", "true");
      s.expect(L.role("button", { name: "Left behind" })).toHaveAttribute("aria-pressed", "true");
      s.expect(Locator.text("Leaked")).toExist();
      s.click(L.role("button", { name: "Type info for EventTarget" }));
      s.expectExact(LoadPileupHovers.make({}));
      s.expect(L.role("tooltip")).toHaveText("Loading definition…");
      s.resolve(LoadPileupHovers, LoadedPileupHovers({ hovers: pileupHovers }));
      s.expect(L.role("tooltip")).toExist();
      s.expect(L.role("link", { name: "MDN Reference ↗" })).toHaveAttribute(
        "href",
        "https://developer.mozilla.org/en-US/docs/Web/API/EventTarget",
      );
      s.fireDocument("keydown", { key: "Escape" }).expectDefaultPrevented();
      s.expect(L.role("tooltip")).toBeAbsent();
      s.click(L.role("button", { name: "AbortSignal cleanup" }));
      s.expect(L.role("button", { name: "AbortSignal cleanup" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      s.expect(Locator.text("Freed")).toExist();
      s.click(L.role("button", { name: "Detached DOM" }));
      s.expect(Locator.text("20,105 nodes")).toExist();
      s.click(
        L.role("button", {
          name: "100 / 100 · Leaked Promise.race against a shutdown promise adds up",
        }),
      );
      s.expect(L.role("button", { name: "Promises" })).toHaveAttribute("aria-pressed", "true");
      s.expect(L.role("button", { name: "Promise.race on shutdown" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      s.click(L.role("button", { name: "Type info for Promise.race" }));
      s.expect(L.role("link", { name: "MDN Reference ↗" })).toHaveAttribute(
        "href",
        "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/race",
      );
    }));

  test("yield trace viewer branches live on caller inputs, supports undo, and resets cleanly", () =>
    runScene("/reports/yield-generators-and-effect/#values-go-out-and-come-back-in", (s) => {
      s.expect(Locator.text("Not started")).toExist();
      s.click(L.role("button", { name: "job.next() start body" }));
      s.expect(Locator.text("Paused at line 2")).toExist();
      s.expect(Locator.text('→ { value: "/api/products/42", done: false }')).toExist();
      s.click(L.role("button", { name: "job.next(503) early return" }));
      s.expect(Locator.text('→ { value: "failed (HTTP 503)", done: true }')).toExist();
      s.click(L.role("button", { name: "Undo Two-way yield step" }));
      s.expect(Locator.text("Paused at line 2")).toExist();
      s.click(L.role("button", { name: "job.next(200) productStatus = 200" }));
      s.expect(Locator.text('→ { value: "/api/products/42/stock", done: false }')).toExist();
      s.click(L.role("button", { name: "job.next(404) out of stock" }));
      s.expect(Locator.text('→ { value: "out of stock", done: true }')).toExist();
      s.click(L.role("button", { name: "Reset Two-way yield trace" }));
      s.expect(Locator.text("Not started")).toExist();
    }));
});
