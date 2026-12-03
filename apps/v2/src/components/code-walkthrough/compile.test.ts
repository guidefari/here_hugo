import { expect, it } from "@effect/vitest";
import { compile } from "./compile";
import { day01Frames } from "./day-01";

it("compiles authored frames to highlighted tokens without changing the source", async () => {
  const walkthrough = await compile("Fetch and retry", day01Frames);
  expect(walkthrough.frames).toHaveLength(8);
  for (const [index, frame] of walkthrough.frames.entries()) {
    expect(frame.code).toBe(day01Frames[index]?.lines.map((line) => line.text).join("\n"));
    expect(
      frame.lines.map((line) => line.tokens.map((token) => token.text).join("")).join("\n"),
    ).toBe(frame.code);
  }
  expect(walkthrough.frames[6]?.code).toContain(
    "Effect.retry({ schedule: retryPolicy, while: retryable })",
  );
  expect(walkthrough.frames[7]?.code).toContain("Effect.retry({ times: 1, while: retryable })");
});

it("rejects broken annotation targets and unstable line identities", async () => {
  const frame = day01Frames[0];
  if (!frame) {
    throw new Error("Missing first lesson frame");
  }
  await expect(compile("Broken focus", [{ ...frame, focus: ["missing"] }])).rejects.toThrow(
    "Missing focus target",
  );
  await expect(
    compile("Duplicate", [
      {
        ...frame,
        lines: [
          { id: "same", text: "a" },
          { id: "same", text: "a" },
        ],
      },
    ]),
  ).rejects.toThrow("Duplicate line");
  await expect(
    compile("Unstable", [
      { ...frame, lines: [{ id: "same", text: "a" }], focus: [] },
      { ...frame, lines: [{ id: "same", text: "b" }], focus: [] },
    ]),
  ).rejects.toThrow("changes text");
  await expect(compile("Empty", [])).rejects.toThrow();
});
