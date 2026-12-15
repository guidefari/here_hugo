import { run } from "./import-tracks.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "user cancels 5s into the import",
  leaveAfterMs: 5000,
  responses: [],
  run,
});
