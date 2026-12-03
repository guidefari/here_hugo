import { Schema } from "effect";

const Diagnostic = Schema.Struct({
  filename: Schema.String,
  code: Schema.String,
  message: Schema.String,
});
const Report = Schema.Struct({ diagnostics: Schema.Array(Diagnostic) });
const Baseline = Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Int));
const baselineFile = Bun.file(new URL("../lint-baseline.json", import.meta.url));
const result = Bun.spawnSync(["bun", "x", "--no-install", "oxlint", ".", "--format=json"], {
  cwd: new URL("..", import.meta.url).pathname,
  stdout: "pipe",
  stderr: "pipe",
});
const output = new TextDecoder().decode(result.stdout);
if (!output.trim()) {
  process.stderr.write(result.stderr);
  process.exit(result.exitCode || 1);
}
const report = Schema.decodeUnknownSync(Schema.fromJsonString(Report))(output);
const counts: Record<string, Record<string, number>> = {};
for (const diagnostic of report.diagnostics) {
  const rules = counts[diagnostic.filename] ?? {};
  rules[diagnostic.code] = (rules[diagnostic.code] ?? 0) + 1;
  counts[diagnostic.filename] = rules;
}
const baseline = Schema.decodeUnknownSync(Schema.fromJsonString(Baseline))(await baselineFile.text());
const regressions = report.diagnostics.filter((diagnostic) =>
  (counts[diagnostic.filename]?.[diagnostic.code] ?? 0) >
    (baseline[diagnostic.filename]?.[diagnostic.code] ?? 0));
for (const diagnostic of regressions) {
  console.error(`${diagnostic.filename}: ${diagnostic.code}: ${diagnostic.message}`);
}
console.log(`${report.diagnostics.length} existing findings; ${regressions.length} unbaselined findings.`);
if (regressions.length > 0 || result.exitCode > 1) {
  process.exit(1);
}
