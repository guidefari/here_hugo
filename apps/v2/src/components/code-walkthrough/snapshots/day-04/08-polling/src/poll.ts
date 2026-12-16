import { Effect, Schedule, Stream } from "effect";
import { makeStatusRequest } from "./simulation.ts";

export const watchJob = (emit: (line: string) => void) =>
  Stream.fromEffectSchedule(
    makeStatusRequest(emit),
    Schedule.spaced("500 millis"),
  ).pipe(
    Stream.changes,
    Stream.takeUntil((status) => status === "complete" || status === "failed"),
    Stream.runForEach((status) => Effect.sync(() => emit(`show ${status}`))),
  );
