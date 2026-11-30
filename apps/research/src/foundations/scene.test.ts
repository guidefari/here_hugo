import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator as L } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, test } from "vitest";
import { arrive, runScene, settleFocus } from "../scene-fixture";
import { breadth, modules, routes, strands } from "./curriculum";
import { moduleHref, routeHref } from "./map";

describe("computer science foundations map", () => {
  test("the library and navigation link to the map", () => runScene("/", (s) => {
    s.expect(L.role("link", { name: "A computer science foundations map" })).toHaveAttribute("href", "/foundations/");
    s.expect(L.role("link", { name: "Foundations" })).toHaveAttribute("aria-current", "false");
  }));

  test("overview preserves strands, modules, breadth, routes, and sources", () => runScene("/foundations/", (s) => {
    s.expect(L.role("heading", { level: 1, name: "A computer science foundations map" })).toExist();
    s.expect(L.role("link", { name: "Foundations" })).toHaveAttribute("aria-current", "page");
    for (const strand of strands) s.expect(L.role("heading", { level: 3, name: strand.title })).toExist();
    for (const module of modules) s.expect(Locator.inside(Locator.attr("class", "fm-map"), Locator.attr("href", moduleHref(module)))).toExist();
    for (const area of breadth) s.expect(L.role("link", { name: area.title })).toExist();
    for (const route of routes) s.expect(L.role("link", { name: route.question })).toHaveAttribute("href", routeHref(route));
    s.expect(L.role("heading", { level: 2, name: "Structure for coverage, curiosity for entry points" })).toExist();
    s.expect(L.role("heading", { level: 2, name: "Sources and scope" })).toExist();
  }));

  test("module selection marks preparation and dependent modules", () => runScene("/foundations/", (s) => {
    arrive(s, "/foundations/networking/");
    s.expect(L.role("heading", { level: 2, name: "Networking" })).toExist();
    s.expect(Locator.text("What happens between an application write and another machine's read?")).toExist();
    s.expect(L.role("link", { name: "10 Networking Selected" })).toHaveAttribute("aria-current", "page");
    s.expect(L.role("link", { name: "08 Operating systems Helps first" })).toHaveAttribute("href", "/foundations/operating-systems/");
    s.expect(L.role("link", { name: "02 Probability and statistics Helps first" })).toExist();
    for (const name of ["12 Distributed systems Builds on it", "13 Security Builds on it", "16 Reliability and recovery Builds on it"]) {
      s.expect(L.role("link", { name })).toExist();
    }
    s.expect(L.role("link", { name: "Where does an observability trace go?" })).toExist();
    s.expect(L.role("link", { name: /Next module 11 Databases, storage/ })).toHaveAttribute("href", "/foundations/databases-storage/");
  }));

  test("URL changes and browser back restore earlier selections", () => runScene("/foundations/networking/", (s) => {
    arrive(s, "/foundations/security/");
    s.expect(L.role("heading", { level: 2, name: "Security foundations" })).toExist();
    arrive(s, "/foundations/networking/");
    s.expect(L.role("heading", { level: 2, name: "Networking" })).toExist();
    arrive(s, "/foundations/");
    s.expect(L.role("heading", { level: 2, name: "Structure for coverage, curiosity for entry points" })).toExist();
  }));

  test("deep-linked modules retain their detail heading", () => runScene("/foundations/concurrency/", (s) => {
    s.expect(L.role("heading", { level: 2, name: "Concurrency and parallelism" })).toExist();
  }));

  test("project routes number each step and link to the relevant modules", () => runScene("/foundations/routes/docker-on-macos/", (s) => {
    s.expect(L.role("heading", { level: 2, name: "Why does Docker need a VM on macOS?" })).toExist();
    s.expect(L.role("link", { name: "Why does Docker need a VM on macOS?" })).toHaveAttribute("aria-current", "page");
    for (const name of ["05 Representation and architecture Step 1", "08 Operating systems Steps 2, 4", "13 Security Step 3"]) {
      s.expect(L.role("link", { name })).toExist();
    }
    s.expect(L.role("link", { name: "Module 13 Security foundations" })).toHaveAttribute("href", "/foundations/security/");
    s.expect(Locator.text("Explain which kernel executes a container's syscalls and separate OS compatibility from instruction-set compatibility.")).toExist();
    arrive(s, "/foundations/routes/slow-query/");
    s.expect(L.role("link", { name: "11 Databases and storage Steps 2, 3" })).toExist();
    s.expect(L.role("link", { name: "15 Performance and experiments Step 4" })).toExist();
  }));

  test("breadth selections keep their connection back to systems", () => runScene("/foundations/breadth/numerical-computing/", (s) => {
    s.expect(L.role("heading", { level: 2, name: "Scientific and numerical computing" })).toExist();
    s.expect(Locator.text("When is a computed answer misleading even though the code has no obvious bug?")).toExist();
    s.expect(Locator.inside(Locator.attr("class", "fm-breadth"), Locator.attr("aria-current", "page"))).toHaveText("Scientific and numerical computing");
  }));

  test("search shows context, survives selection, and clears with focus", () => runScene("/foundations/", (s) => {
    s.type(L.label("Find a concept"), "TLS");
    s.expect(L.role("status")).toHaveText("1 match for “TLS”");
    s.expect(Locator.text("DNS, HTTP, TLS, proxies, load balancers, and connection reuse.")).toExist();
    s.expect(L.role("link", { name: "10 Networking Match" })).toExist();
    s.expect(Locator.inside(Locator.attr("class", "fm-map"), Locator.attr("href", "/foundations/security/"))).toHaveAttribute("class", /is-dimmed/);
    arrive(s, "/foundations/networking/");
    s.expect(L.label("Find a concept")).toHaveValue("TLS");
    s.expect(L.role("link", { name: "10 Networking Selected Match" })).toExist();
    s.type(L.label("Find a concept"), "quantum gravity");
    s.expect(L.role("status")).toHaveText("0 matches for “quantum gravity”");
    s.click(L.role("button", { name: "Clear search" })).expectExact(HtmlCommand.Focus);
    settleFocus(s);
    s.expect(L.label("Find a concept")).toHaveValue("");
    s.expect(L.role("button", { name: "Clear search" })).toBeAbsent();
  }));

  test("search also reaches breadth and project routes", () => runScene("/foundations/", (s) => {
    s.type(L.label("Find a concept"), "idempotency");
    s.expect(L.role("link", { name: "12 Distributed systems" })).toExist();
    s.expect(Locator.inside(Locator.attr("class", "fm-results"), L.role("link", { name: "Why is this release or job duplicated?" }))).toExist();
    s.type(L.label("Find a concept"), "accessibility");
    s.expect(Locator.inside(Locator.attr("class", "fm-results"), L.role("link", { name: "Human-computer interaction and accessibility" }))).toExist();
  }));

  for (const path of ["/foundations/not-a-module/", "/foundations/routes/nope/", "/foundations/networking/extra/"]) {
    test(`unknown path ${path} offers a way back`, () => runScene(path, (s) => {
      s.expect(L.role("heading", { level: 2, name: "Not on this map." })).toExist();
      s.expect(L.role("link", { name: "Back to the foundations map" })).toHaveAttribute("href", "/foundations/");
    }));
  }
});

describe("foundations diagrams", () => {
  test("a module's connections graph links both directions", () => runScene("/foundations/networking/", (s) => {
    s.expect(Locator.text("3 modules help first; 3 build on Networking. Preparation, not a gate.")).toExist();
    s.expect(Locator.inside(Locator.attr("aria-label", "Helps first"), L.role("link", { name: "08 Operating systems" }))).toHaveAttribute("href", "/foundations/operating-systems/");
    s.expect(Locator.inside(Locator.attr("aria-label", "Builds on it"), L.role("link", { name: "13 Security" }))).toHaveAttribute("href", "/foundations/security/");
  }));

  test("detail pages trade the hero for a trail back to the map", () => runScene("/foundations/networking/", (s) => {
    s.expect(L.role("link", { name: "A computer science foundations map" })).toHaveAttribute("href", "/foundations/");
    s.expect(Locator.text("State and communication")).toExist();
  }));

  test("a route draws its path across the strands", () => runScene("/foundations/routes/slow-query/", (s) => {
    s.expect(L.role("img", { name: /Why is this query slow\? The route crosses \d of the four strands in 4 steps\./ })).toExist();
  }));
});
