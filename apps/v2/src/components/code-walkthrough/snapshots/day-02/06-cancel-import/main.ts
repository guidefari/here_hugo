import { run } from "./import-tracks.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "user cancels 1.2s into the import",
  leaveAfterMs: 1200,
  responses: [],
  run,
});
