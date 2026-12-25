import { join } from "node:path";
import {
  CompilerFailure,
  computeHovers as computeSharedHovers,
} from "@here/annotated-code/compiler";
import type { Hover, HoverRequest } from "@here/annotated-code/compiler";

export { CompilerFailure };
export type { Hover, HoverRequest };

export const SHARED_SOURCE = `export class NetworkError extends Error {}

export class HttpError extends Error {
  constructor(readonly status: number) {
    super(\`HTTP \${status}\`)
  }
}

/**
 * Returns true for NetworkError or HttpError with status 502, 503, or 504.
 * Returns false for all other causes.
 */
export const retryable = (cause: unknown): boolean =>
  cause instanceof NetworkError ||
  (cause instanceof HttpError && [502, 503, 504].includes(cause.status))
`;

export const computeHovers = (
  requests: ReadonlyArray<HoverRequest>,
  root: string = join(process.cwd(), ".walkthrough-types"),
  shared: ReadonlyMap<string, string> = new Map(),
) =>
  computeSharedHovers(requests, {
    root,
    shared: new Map<string, string>([["errors.ts", SHARED_SOURCE], ...shared]),
  });
