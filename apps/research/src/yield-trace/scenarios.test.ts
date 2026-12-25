import { describe, expect, test } from "vitest";
import { evaluateYieldTrace, resolveYieldTraceScenario, yieldTraceScenarios } from "./scenarios";

describe("yield trace engine", () => {
  test("every scenario's initial and branched states reference valid line ids", () => {
    const branches: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
      ["two-way", []],
      ["two-way", ["start"]],
      ["two-way", ["start", "product-200", "stock-200", "exhausted"]],
      ["two-way", ["start", "product-503"]],
      ["interrupt", ["return-early"]],
      ["interrupt", ["start", "throw-timeout", "return-in-catch"]],
      ["saga", ["start", "reject-503"]],
      ["saga", ["start", "resolve-200"]],
      ["effect-gen", ["start", "resume-product", "resume-stock"]],
      ["effect-fail", ["fail-503", "short-circuit"]],
      ["effect-fail", ["ok-200"]],
    ];

    for (const [id, actions] of branches) {
      const scenario = resolveYieldTraceScenario(id);
      const validIds = new Set(scenario.lines.map((line) => line.id));
      const snap = evaluateYieldTrace(id, actions);
      expect(validIds.has(snap.activeLine)).toBe(true);
      for (const skipped of snap.skippedLines) {
        expect(validIds.has(skipped)).toBe(true);
      }
    }
    expect(yieldTraceScenarios.length).toBe(5);
  });

  test("two-way yield branches cleanly on 200 vs 503", () => {
    const ok = evaluateYieldTrace("two-way", ["start", "product-200", "stock-404"]);
    expect(ok.trace.at(-1)?.result).toBe('{ value: "out of stock", done: true }');
    expect(ok.status).toBe("done");

    const fail = evaluateYieldTrace("two-way", ["start", "product-503"]);
    expect(fail.trace.at(-1)?.result).toBe('{ value: "failed (HTTP 503)", done: true }');
    expect(fail.skippedLines).toEqual(["l4", "l5"]);
  });

  test("interrupt proves .return() before first .next() skips finally", () => {
    const beforeStart = evaluateYieldTrace("interrupt", ["return-early"]);
    expect(beforeStart.consoleLogs).toEqual([]);
    expect(beforeStart.trace.at(-1)?.result).toBe('{ value: "cancelled", done: true }');

    const afterThrow = evaluateYieldTrace("interrupt", [
      "start",
      "throw-timeout",
      "return-in-catch",
    ]);
    expect(afterThrow.consoleLogs).toEqual(["released connection"]);
    expect(afterThrow.trace.at(-1)?.result).toBe('{ value: "cancelled", done: true }');
  });

  test("effect-fail proves JS finally is skipped on Effect.fail but runs on 200 OK", () => {
    const failed = evaluateYieldTrace("effect-fail", ["fail-503", "short-circuit"]);
    expect(failed.consoleLogs).toEqual(["Effect.ensuring"]);
    expect(failed.trace.at(-1)?.result).toBe('"Effect.catch: HTTP 503"');

    const ok = evaluateYieldTrace("effect-fail", ["ok-200"]);
    expect(ok.consoleLogs).toEqual(["JS finally", "Effect.ensuring"]);
    expect(ok.trace.at(-1)?.result).toBe('"ok (200)"');
  });
});
