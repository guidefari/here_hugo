import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { Effect, Stream } from "effect";
import { describe, expect, it } from "vitest";
import { consume as typescript } from "./day-04/01-typescript/src/consume";
import { consume as effect } from "./day-04/02-effect/src/consume";
import { demo as typescriptDemo } from "./day-04/01-typescript/src/demo";
import { demo as effectDemo } from "./day-04/02-effect/src/demo";
import { readReply } from "./day-04/02-effect/src/reply/read";
import { showReads } from "./day-04/01-typescript/src/framing";
import type { FramingStep } from "./day-04/01-typescript/src/playback";
import { showEvents } from "./day-04/01-typescript/src/show-events";

it("keeps the previous words until each decoded delta is appended", async () => {
  const steps: Array<FramingStep> = [];
  await showEvents(
    () => {},
    new AbortController().signal,
    10,
    (step) => steps.push(step),
  );
  expect(steps.map((step) => step.answer)).toEqual([
    "",
    "On weekdays,",
    "On weekdays,",
    "On weekdays, the café closes",
    "On weekdays, the café closes",
    "On weekdays, the café closes at 6 pm.",
    "On weekdays, the café closes at 6 pm.",
    "On weekdays, the café closes at 6 pm.",
  ]);
  expect(steps.at(-1)).toMatchObject({
    label: "Event 4",
    status: "Reply complete",
  });
});

it("waits for a complete event and reads two events from the last chunk", async () => {
  const lines: Array<string> = [];
  const steps: Array<FramingStep> = [];
  await showReads(
    (line) => lines.push(line),
    new AbortController().signal,
    10,
    (step) => steps.push(step),
  );
  expect(lines[0]).toContain("SyntaxError");
  expect(steps[2]).toMatchObject({
    previous: 'data: {"type"',
    incoming: ':"delta","text":"On weekdays,"}',
    answer: "",
  });
  expect(steps[3]).toMatchObject({
    previous: 'data: {"type":"delta","text":" the caf',
    answer: "On weekdays,",
  });
  expect(steps.at(-1)?.answer).toBe("On weekdays, the café closes at 6 pm.");
  expect(lines.slice(1)).toEqual([
    'Read 1: data: {"type"',
    expect.stringContaining(
      'Read 2: :"delta","text":"On weekdays,"} ↵↵ data: ',
    ),
    '  → Text: "On weekdays,"',
    'Read 3: é closes"} ↵↵',
    '  → Text: " the café closes"',
    expect.stringContaining("Read 4: data: "),
    '  → Text: " at 6 pm."',
    "  → Reply complete",
  ]);
});

const run = promisify(execFile);
const implementations = [
  { name: "01-typescript", consume: typescript, demo: typescriptDemo },
  { name: "02-effect", consume: effect, demo: effectDemo },
];
const frame = (event: unknown) =>
  new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);

it("lets a caller collect text without handling provider events", async () => {
  const response = new Response(
    new Blob([
      frame({ type: "delta", text: "At " }),
      frame({ type: "delta", text: "6 pm." }),
      frame({ type: "completed" }),
      frame({ type: "failed", message: "Too late" }),
    ]),
  );
  const text = await Effect.runPromise(Stream.runCollect(readReply(response)));
  expect(text).toEqual(["At ", "6 pm."]);
});

describe.each(implementations)(
  "$name HTTP reply",
  ({ name, consume, demo }) => {
    it("runs completion, Stop and unexpected EOF over real loopback HTTP", async () => {
      const entry = fileURLToPath(
        new URL(`./day-04/${name}/src/index.ts`, import.meta.url),
      );
      const { stdout } = await run(
        "node",
        ["--experimental-strip-types", entry],
        { timeout: 22_000 },
      );
      const lines = stdout.trim().split("\n");
      const [, success, stop, disconnect] = stdout.split("\n\n");
      expect(success).toContain(
        'answer: "On weekdays, the café closes at 6 pm."',
      );
      expect(success).toContain("Completed:");
      expect(stop).toMatch(/Waiting for the next chunk.*\n.*user presses Stop/);
      expect(stop).toContain('Stopped: keep "On weekdays," without an error.');
      expect(stop).not.toContain("the café");
      expect(disconnect).toContain(
        'Failed: keep "On weekdays, the café closes"',
      );
      expect(disconnect).toContain("Unexpected EOF before completed");
      expect(
        lines.filter((line) => line.endsWith("Server stopped sending data.")),
      ).toHaveLength(3);
    }, 25_000);

    it.each(["success", "stop", "disconnect"] as const)(
      "runs the browser-safe %s consumer",
      async (mode) => {
        const lines: Array<string> = [];
        await demo(
          mode,
          (line) => lines.push(line),
          new AbortController().signal,
        );
        expect(
          lines.some((line) => line.includes("response body closed")),
        ).toBe(true);
        const expected = {
          success: "Completed: the full reply is ready.",
          stop: 'Stopped: keep "On weekdays," without an error.',
          disconnect:
            'Failed: keep "On weekdays, the café closes" and show an error: Unexpected EOF before completed',
        };
        expect(lines.at(-1)).toContain(expected[mode]);
        if (mode === "stop") {
          expect(lines.join("\n")).toMatch(
            /Waiting for the next chunk.*\n.*user presses Stop\n.*response body closed/,
          );
        }
      },
    );

    it("reports an explicit failed event without losing the partial answer", async () => {
      let cancelled = false;
      const response = new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(frame({ type: "delta", text: "Partial" }));
            controller.enqueue(
              frame({ type: "failed", message: "Provider overloaded" }),
            );
          },
          cancel() {
            cancelled = true;
          },
        }),
      );
      const result = await consume(
        async () => response,
        () => {},
        new AbortController().signal,
      );
      expect(result).toEqual({
        status: "failed",
        answer: "Partial",
        message: "Provider overloaded",
      });
      expect(cancelled).toBe(true);
    });

    it("does not read beyond completed and cancels an otherwise open body", async () => {
      let cancelled = false;
      const response = new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(frame({ type: "completed" }));
            controller.enqueue(frame({ type: "delta", text: "Too late" }));
          },
          cancel() {
            cancelled = true;
          },
        }),
      );
      expect(
        await consume(
          async () => response,
          () => {},
          new AbortController().signal,
        ),
      ).toEqual({ status: "completed", answer: "" });
      expect(cancelled).toBe(true);
    });

    it("cancels a pending read when the external signal is aborted", async () => {
      const external = new AbortController();
      const lines: Array<string> = [];
      let timer: ReturnType<typeof setTimeout> | undefined;
      const running = demo(
        "success",
        (line) => {
          lines.push(line);
          if (line.includes('answer: "On weekdays,"')) {
            timer = setTimeout(() => external.abort(), 25);
          }
        },
        external.signal,
      );
      try {
        await running;
      } finally {
        clearTimeout(timer);
      }
      expect(lines.at(-1)).toContain(
        'Stopped: keep "On weekdays," without an error.',
      );
      expect(lines.some((line) => line.includes("response body closed"))).toBe(
        true,
      );
    });

    it("does not open a request after cancellation", async () => {
      const controller = new AbortController();
      controller.abort();
      let opened = false;
      const result = await consume(
        async () => {
          opened = true;
          return new Response();
        },
        () => {},
        controller.signal,
      );
      expect(result).toEqual({ status: "stopped", answer: "" });
      expect(opened).toBe(false);
    });

    it("rejects malformed event payloads and cancels the source", async () => {
      let cancelled = false;
      const response = new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(frame({ type: "delta", text: 42 }));
          },
          cancel() {
            cancelled = true;
          },
        }),
      );
      const result = await consume(
        async () => response,
        () => {},
        new AbortController().signal,
      );
      expect(result.status).toBe("failed");
      expect(result.answer).toBe("");
      expect(cancelled).toBe(true);
    });
  },
);
