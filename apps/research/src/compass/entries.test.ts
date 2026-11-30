import { describe, expect, test } from "vitest";
import { Schema } from "effect";
import generated from "../../.generated/reports.json";
import { Report } from "../report";
import { roomFor } from "../rooms";
import { indexEntries } from "./entries";

const reports = Schema.decodeUnknownSync(Schema.Array(Report))(generated);

describe("index entries", () => {
  test("an empty query lists nothing", () => {
    expect(indexEntries(reports, "  ")).toEqual([]);
  });

  test("finds rooms by name and ranks title matches first", () => {
    const [first] = indexEntries(reports, "wheel");
    expect(first).toMatchObject({ kind: "Room", title: "Wheels", href: "/wheels/" });
  });

  test("the GPU lab needs a full document load", () => {
    expect(indexEntries(reports, "gpu lab").find((entry) => entry.kind === "Room")).toMatchObject({ href: "/gpu/", reload: true });
  });

  test("every term must match, across tags and descriptions", () => {
    const results = indexEntries(reports, "sops age");
    expect(results[0]).toMatchObject({ kind: "Report", href: "/reports/sops/" });
  });

  test("source notes point back to their report", () => {
    const note = indexEntries(reports, "jsr").find((entry) => entry.kind === "Note");
    expect(note?.detail).toBe("Source note in Cloudflare can challenge npm beyond delivery");
  });
});

describe("rooms", () => {
  test("reports belong to the library", () => {
    expect(roomFor("/reports/sops/")).toBe("library");
    expect(roomFor("/foundations/routes/x/")).toBe("foundations");
    expect(roomFor("/wheels")).toBe("wheels");
  });
});
