import { Schema } from "effect";

export const LintReport = Schema.Struct({
  diagnostics: Schema.Array(
    Schema.Struct({
      filename: Schema.String,
      code: Schema.String,
      message: Schema.String,
    }),
  ),
});

export const LintBaseline = Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Int));

export function reportLint(
  report: typeof LintReport.Type,
  baseline: typeof LintBaseline.Type,
): boolean {
  const counts = new Map<string, Map<string, number>>();
  for (const diagnostic of report.diagnostics) {
    const rules = counts.get(diagnostic.filename) ?? new Map<string, number>();
    rules.set(diagnostic.code, (rules.get(diagnostic.code) ?? 0) + 1);
    counts.set(diagnostic.filename, rules);
  }
  const regressions = report.diagnostics.filter(
    (diagnostic) =>
      (counts.get(diagnostic.filename)?.get(diagnostic.code) ?? 0) >
      (baseline[diagnostic.filename]?.[diagnostic.code] ?? 0),
  );
  for (const diagnostic of regressions) {
    console.error(`${diagnostic.filename}: ${diagnostic.code}: ${diagnostic.message}`);
  }
  console.log(
    `${report.diagnostics.length} existing findings; ${regressions.length} unbaselined findings.`,
  );
  return regressions.length === 0;
}
