import { Effect } from "effect";

export interface Row {
  readonly line: number;
  readonly sku: string;
}

const started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const demoRows = 12;
let begun = 0;
let finished = 0;

export async function* readExport(file: string): AsyncGenerator<Row> {
  if (file === "missing.csv") {
    throw new Error("Export not found");
  }
  log(`opening ${file}: 5,000 rows, this demo reads the first ${demoRows}`);
  for (let line = 1; line <= demoRows; line++) {
    await wait(20);
    log(`read row ${line} (${line - finished} read but not imported yet)`);
    yield { line, sku: `SKU-${1000 + line}` };
  }
}

export const importRow = (row: Row) =>
  Effect.gen(function* () {
    begun += 1;
    log(`row ${row.line} importing ${row.sku} (${begun - finished} importing)`);
    yield* Effect.sleep("300 millis");
    finished += 1;
    log(`row ${row.line} imported`);
  });
