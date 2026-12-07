import { Effect, Logger, References, Tracer } from "effect";
import type { Exit } from "effect";
import { log } from "./simulate.ts";

class LoggedSpan extends Tracer.NativeSpan {
  end(endTime: bigint, exit: Exit.Exit<unknown, unknown>): void {
    super.end(endTime, exit);
    log(`span ${this.name} ended: ${exit._tag}`);
  }
}

const tracer = Tracer.make({
  span(options) {
    log(`span ${options.name} started`);
    return new LoggedSpan(options);
  },
});

const show = (value: unknown) =>
  typeof value === "string" ? value : JSON.stringify(value);

const logger = Logger.make(({ logLevel, message }) => {
  const parts = Array.isArray(message) ? message : [message];
  log(`${logLevel.toLowerCase()} ${parts.map(show).join(" ")}`);
});

export const observe = <A, E>(effect: Effect.Effect<A, E>) =>
  effect.pipe(
    Effect.withTracer(tracer),
    Effect.provide(Logger.layer([logger])),
    Effect.provideService(References.MinimumLogLevel, "Debug"),
  );
