import { expect, it } from "vitest";
import { View } from "./route";
import { currentSection, sectionOf, sections } from "./section";

it("places every routable view in exactly one section or in the utilities", () => {
  const listed = sections.flatMap((section) => section.views.map((link) => link.view));
  expect(new Set(listed).size).toBe(listed.length);
  for (const view of View.literals) {
    const section = currentSection(view);
    expect(section === null).toBe(sectionOf[view] === null);
    if (
      view !== "recording" &&
      view !== "album" &&
      view !== "artist" &&
      view !== "credit" &&
      view !== "upcoming" &&
      view !== "now"
    ) {
      expect(section?.views.some((link) => link.view === view)).toBe(true);
    }
  }
});

it("keeps recording pages under Listening and Upcoming outside the sections", () => {
  expect(currentSection("recording")?.id).toBe("listening");
  expect(currentSection("upcoming")).toBeNull();
  expect(currentSection("labels")?.id).toBe("library");
  expect(currentSection("album")?.id).toBe("library");
  expect(currentSection("artist")?.id).toBe("library");
});
