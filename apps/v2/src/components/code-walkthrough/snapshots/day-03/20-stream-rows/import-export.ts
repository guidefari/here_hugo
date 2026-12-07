import { Stream } from "effect";
import { importRow, readExport } from "./simulate.ts";

export const importExport = (file: string) =>
  Stream.fromAsyncIterable(
    readExport(file),
    (cause) => new Error("Could not read the export", { cause }),
  ).pipe(Stream.mapEffect(importRow, { concurrency: 3 }), Stream.runDrain);
