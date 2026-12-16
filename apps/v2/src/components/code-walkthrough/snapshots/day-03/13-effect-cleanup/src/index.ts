import { Effect } from "effect";
import { createImportSimulation } from "../simulation/session.ts";
import { log } from "../simulation/log.ts";
import { importWithSession } from "./import-with-session.ts";
import { Session } from "./session.ts";

const simulation = createImportSimulation((event) => {
  if (event.type === "opened") log("session opened");
  if (event.type === "begin" && event.lane === "importing")
    log("import started");
  if (event.type === "end" && event.lane === "importing" && event.interrupted) {
    log("import interrupted");
  }
  if (event.type === "begin" && event.lane === "close session") {
    log("closing session (simulated 1s acknowledgement)");
  }
  if (event.type === "closed") log("session closed");
});

const caller = new AbortController();
const cancel = setTimeout(() => {
  log("caller requests cancellation");
  caller.abort();
}, 1200);

log("starting import (simulated work takes 4s)");
try {
  await Effect.runPromise(
    importWithSession.pipe(Effect.provideService(Session, simulation)),
    {
      signal: caller.signal,
    },
  );
  log("caller returns: import completed");
} catch {
  log("caller returns: import cancelled");
} finally {
  clearTimeout(cancel);
}
