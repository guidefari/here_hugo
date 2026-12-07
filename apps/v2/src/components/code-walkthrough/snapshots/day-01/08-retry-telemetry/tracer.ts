import { log } from "./simulate.ts";

export const SpanStatusCode = { UNSET: 0, OK: 1, ERROR: 2 };

export interface Span {
  addEvent(name: string, attributes?: Readonly<Record<string, number>>): void;
  setStatus(status: { readonly code: number }): void;
  end(): void;
}

export interface Tracer {
  startActiveSpan<F>(name: string, fn: (span: Span) => F): F;
}

export const consoleTracer: Tracer = {
  startActiveSpan(name, fn) {
    log(`span ${name} started`);
    let status = "UNSET";
    return fn({
      addEvent: (event, attributes) =>
        log(`span event ${event} ${JSON.stringify(attributes)}`),
      setStatus: ({ code }) => {
        status = code === SpanStatusCode.ERROR ? "ERROR" : "OK";
      },
      end: () => log(`span ${name} ended, status ${status}`),
    });
  },
};
