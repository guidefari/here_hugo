import { parseArgs } from "node:util";
import { Schema } from "effect";
import { PerformanceCapture } from "./capture-schema";
import { summarizeCapture } from "./summarize";

const required = (name: string, value: string | undefined) => {
  if (value === undefined || !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(value)) {
    throw new Error(`--${name} requires a non-empty identifier`);
  }
  return value;
};
const shellQuote = (value: string) => `'${value.replaceAll("'", String.raw`'\''`)}'`;

export async function runPerformanceCommand(args: ReadonlyArray<string>) {
  const { values } = parseArgs({
    args: [...args],
    strict: true,
    options: {
      tab: { type: "string" },
      label: { type: "string" },
      device: { type: "string" },
      browser: { type: "string" },
      implementation: { type: "string" },
      scenario: { type: "string", default: "m54-cutaway" },
      framing: { type: "string" },
      host: { type: "string" },
      browse: { type: "string", default: "browse" },
      duration: { type: "string", default: "12000" },
      warmup: { type: "string", default: "2000" },
      hz: { type: "string" },
    },
  });

  const label = required("label", values.label);
  const tab = required("tab", values.tab);
  const device = required("device", values.device);
  const browser = required("browser", values.browser);
  const implementation = required("implementation", values.implementation);
  const scenario = required("scenario", values.scenario);
  const cameraFraming = values.framing ?? "scenario-default";
  const durationMs = Number(values.duration);
  const warmupMs = Number(values.warmup);
  const targetHz = Number(values.hz);
  if (!Number.isFinite(durationMs) || durationMs < 1000 || durationMs > 60_000) {
    throw new Error("--duration must be between 1000 and 60000 milliseconds");
  }
  if (!Number.isFinite(warmupMs) || warmupMs < 0 || warmupMs > 30_000) {
    throw new Error("--warmup must be between 0 and 30000 milliseconds");
  }
  if (!Number.isFinite(targetHz) || targetHz <= 0 || targetHz > 1000) {
    throw new Error("--hz must be a positive refresh rate up to 1000");
  }

  const root = new URL("../../../", import.meta.url).pathname;
  async function run(command: ReadonlyArray<string>) {
    const child = Bun.spawn([...command], {
      cwd: root,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [output, error, exitCode] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (exitCode !== 0) {
      throw new Error(`Command failed (${exitCode}): ${error.trim()}`);
    }
    return output.trim();
  }
  const revision = await run(["git", "rev-parse", "HEAD"]);
  const worktreeDirty = (await run(["git", "status", "--porcelain"])).length > 0;
  const harness = new Bun.CryptoHasher("sha256");
  for (const file of [
    "command.ts",
    "capture-browser.ts",
    "capture-schema.ts",
    "scenarios.ts",
    "summarize.ts",
  ]) {
    harness.update(await Bun.file(new URL(file, import.meta.url)).text());
  }
  const harnessSha256 = harness.digest("hex");
  const build = await Bun.build({
    entrypoints: [new URL("capture-browser.ts", import.meta.url).pathname],
    target: "browser",
    format: "cjs",
    minify: true,
  });
  const artifact = build.outputs[0];
  if (!build.success || artifact === undefined) {
    throw new Error("Could not build the browser performance collector");
  }
  const browserModule = await artifact.text();
  const expression = `(async () => { const module = { exports: {} }; const exports = module.exports; ${browserModule}; return await module.exports.captureBrowserPerformance(${JSON.stringify({ warmupMs, durationMs, scenario })}); })()`;
  const browseArguments = [
    values.browse,
    "eval",
    "--tab",
    tab,
    "--timeout",
    String(warmupMs + durationMs + 15_000),
    "--expression",
    expression,
  ];
  let command = browseArguments;
  if (values.host !== undefined) {
    if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$/.test(values.host)) {
      throw new Error("--host must be a hostname or user@hostname");
    }
    command = [
      "ssh",
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=10",
      values.host,
      browseArguments.map(shellQuote).join(" "),
    ];
  }
  const capture = Schema.decodeUnknownSync(Schema.fromJsonString(PerformanceCapture))(
    await run(command),
  );
  const summary = summarizeCapture(capture, targetHz);
  const recordedAt = new Date().toISOString();
  const result = {
    formatVersion: 2,
    recordedAt,
    label,
    device,
    browser,
    implementation,
    scenario,
    cameraFraming,
    source: { revision, worktreeDirty, harnessSha256 },
    sampling: { warmupMs, requestedDurationMs: durationMs, targetHz },
    limitations: [
      "rAF cadence is not rendered FPS or GPU execution time.",
      "Navigation timings describe this document load, not repeated cold-load percentiles.",
      "Resource timing sizes can be zero for cached or cross-origin resources and are not bundle sizes.",
      "Dev-server and built-app results must not be compared as equivalent.",
      "CPU submission is not GPU execution time; GPU and JS heap timings are unavailable.",
      "The record is a lab sample, not production real-user monitoring.",
    ],
    summary,
    capture,
  };
  const file = new URL(`runs/${recordedAt.replaceAll(":", "-")}-${label}.json`, import.meta.url);
  await Bun.write(file, `${JSON.stringify(result, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify({ file: file.pathname, ...summary }, null, 2)}\n`);
  if (!summary.valid) {
    process.exitCode = 1;
  }
}
