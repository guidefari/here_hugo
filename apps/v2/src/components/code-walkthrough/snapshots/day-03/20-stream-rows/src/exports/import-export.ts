import { Stream } from "effect";
import { importRow, readExport } from "../../simulation/export-rows.ts";
import { ReadExportError } from "./errors.ts";

export const importExport = (file: string) =>
  Stream.fromAsyncIterable(
    readExport(file),
    (cause) => new ReadExportError({ file, cause }),
  ).pipe(Stream.mapEffect(importRow, { concurrency: 3 }), Stream.runDrain);
