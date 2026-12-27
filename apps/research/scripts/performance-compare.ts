import { Schema } from "effect";
import { PerformanceRecord, compareRuns } from "../performance/compare";

const args = Bun.argv.slice(2);
const split = args.indexOf("--");
if (split < 0) {
  throw new Error("Usage: perf:compare BEFORE_1 BEFORE_2 BEFORE_3 -- AFTER_1 AFTER_2 AFTER_3");
}
const read = async (file: string) =>
  Schema.decodeUnknownSync(Schema.fromJsonString(PerformanceRecord))(await Bun.file(file).text());
const [before, after] = await Promise.all([
  Promise.all(args.slice(0, split).map(read)),
  Promise.all(args.slice(split + 1).map(read)),
]);
process.stdout.write(`${JSON.stringify(compareRuns(before, after), null, 2)}\n`);
