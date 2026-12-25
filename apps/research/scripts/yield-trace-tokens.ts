import type { Line } from "@here/annotated-code";
import { highlightLines } from "@here/annotated-code/compiler";
import { yieldTraceScenarios } from "../src/yield-trace/scenarios";

export async function compileYieldTraces(): Promise<Record<string, ReadonlyArray<Line>>> {
  const compiled: Record<string, ReadonlyArray<Line>> = {};
  for (const scenario of yieldTraceScenarios) {
    compiled[scenario.id] = await highlightLines(scenario.lines, [], { lang: "typescript" });
  }
  return compiled;
}
