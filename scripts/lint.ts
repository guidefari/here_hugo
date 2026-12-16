import { Schema } from "effect";
import { LintBaseline, LintReport, reportLint } from "./lint-report";

const baselineFile = Bun.file(new URL("../lint-baseline.json", import.meta.url));
const result = Bun.spawnSync(
  ["bun", "x", "--no-install", "oxlint", ".", "--format=json", "--threads=2"],
  {
    cwd: new URL("..", import.meta.url).pathname,
    stdout: "pipe",
    stderr: "pipe",
  },
);
const output = new TextDecoder().decode(result.stdout);
if (!output.trim()) {
  process.stderr.write(result.stderr);
  process.exit(result.exitCode || 1);
}
const report = Schema.decodeUnknownSync(Schema.fromJsonString(LintReport))(output);
const baseline = Schema.decodeUnknownSync(Schema.fromJsonString(LintBaseline))(
  await baselineFile.text(),
);
if (!reportLint(report, baseline) || result.exitCode > 1) {
  process.exit(1);
}
