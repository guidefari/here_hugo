import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { consume as typescript } from "./day-04/01-typescript/src/consume";
import { consume as effect } from "./day-04/02-effect/src/consume";
import { demo as typescriptDemo } from "./day-04/01-typescript/src/demo";
import { demo as effectDemo } from "./day-04/02-effect/src/demo";

const run = promisify(execFile);
const implementations = [
  { name: "01-typescript", consume: typescript, demo: typescriptDemo },
  { name: "02-effect", consume: effect, demo: effectDemo },
];
const frame = (event: unknown) =>
  new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);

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
        { timeout: 15_000 },
      );
      const lines = stdout.trim().split("\n");
      expect(lines.every((line) => /^\[\d+\.\d{2}s\]/.test(line))).toBe(true);
      expect(stdout).toContain(
        'success: outcome: {"status":"completed","answer":"On weekdays, the café closes at 6 pm."}',
      );
      expect(stdout).toContain(
        'stop: outcome: {"status":"stopped","answer":"On weekdays,"}',
      );
      expect(stdout).toContain(
        'disconnect: outcome: {"status":"failed","answer":"On weekdays, the café closes","message":"Unexpected EOF before completed"}',
      );
      expect(stdout).not.toContain('stop: answer: "On weekdays, the café');
      expect(
        lines.filter((line) => line.includes("producer timer cleared")),
      ).toHaveLength(3);
      expect(
        lines.filter((line) => line.endsWith("server closed")),
      ).toHaveLength(3);
    }, 20_000);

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
          success:
            '{"status":"completed","answer":"On weekdays, the café closes at 6 pm."}',
          stop: '{"status":"stopped","answer":"On weekdays,"}',
          disconnect:
            '{"status":"failed","answer":"On weekdays, the café closes","message":"Unexpected EOF before completed"}',
        };
        expect(lines.at(-1)).toContain(`outcome: ${expected[mode]}`);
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
        '{"status":"stopped","answer":"On weekdays,"}',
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
