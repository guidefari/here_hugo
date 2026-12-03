import type { SourceFrame, SourceLine } from "./compile";

const line = (id: string, text: string): SourceLine => ({ id, text });
const effectImport = line("effect-fetch-import", 'import { Effect } from "effect"');
const networkImport = line(
  "effect-network-import",
  'import { NetworkError } from "../shared/errors"',
);
const errorsImport = line(
  "errors-import",
  'import { NetworkError, HttpError } from "../shared/errors"',
);
const blank = line("blank", "");
const start = line("effect-start", "const get = Effect.fnUntraced(function* (url: string) {");
const promise = line("effect-promise", "  const response = yield* Effect.tryPromise({");
const fetch = line("effect-fetch", "    try: (signal) => fetch(url, { signal }),");
const network = line(
  "effect-network",
  '    catch: (cause) => new NetworkError("Fetch failed", { cause })',
);
const close = line("effect-promise-end", "  })");
const status = line(
  "effect-http",
  "  if (!response.ok) return yield* Effect.fail(new HttpError(response.status))",
);
const end = [line("effect-return", "  return response"), line("effect-end", "})")];
const inferredDocs = [
  line("effect-get-doc-open", "/**"),
  line("effect-get-doc-result", " * Makes one request, succeeding with a Response."),
  line(
    "effect-get-doc-errors",
    " * HttpError structurally fits NetworkError, so TypeScript simplifies their error union to NetworkError.",
  ),
  line("effect-get-doc-close", " */"),
];
const fetchProse = {
  id: "effect-fetch-promise",
  text: "fetch returns a Promise. Effect.tryPromise lets us use it here. On success, yield* gives us the response, where the plain version used await.",
};
const networkProse = {
  id: "effect-fetch-network",
  text: "Give Effect.tryPromise a catch callback to name the connection failure NetworkError and preserve its original cause. The try callback still makes the request.",
};
const statusProse = {
  id: "effect-fetch-status",
  text: "response.ok is true for statuses from 200 to 299. When it is false, Effect.fail stops this attempt with HttpError. Otherwise, return the response.",
};
const inferredProse = {
  id: "effect-fetch-inferred",
  text: "TypeScript figures out this function's type from the code. Hover get for its type and the error-class detail.",
};
const api = (symbol: string) => ({
  label: `Effect.${symbol}`,
  href: `https://effect.website/docs/v4/api/effect/Effect/#${symbol}`,
});
const fetchReferences = (promiseLine: string) => [
  { text: "fetch", line: promiseLine, symbol: "fetch" },
  { text: "Effect.tryPromise", line: promiseLine, symbol: "tryPromise" },
];
const namedReferences = [
  ...fetchReferences("effect-promise").filter(({ text }) => text !== "fetch"),
  { text: "fetch", line: "effect-fetch", symbol: "fetch" },
  { text: "NetworkError", line: "effect-network", symbol: "NetworkError" },
];
const checkedReferences = [
  ...namedReferences,
  { text: "response.ok", line: "effect-http", symbol: "ok" },
  { text: "Effect.fail", line: "effect-http", symbol: "fail" },
  { text: "HttpError", line: "effect-http", symbol: "HttpError" },
];
const namedLines = [start, promise, fetch, network, close];
const checkedLines = [
  effectImport,
  errorsImport,
  blank,
  ...inferredDocs,
  ...namedLines,
  status,
  ...end,
];

export const effectFetchFrames: ReadonlyArray<SourceFrame> = [
  {
    title: "Use fetch inside Effect",
    filename: "effect/fetch.ts",
    group: "effect-fetch",
    prose: [fetchProse],
    explanation: fetchProse.text,
    implication: "",
    docs: [api("fnUntraced"), api("tryPromise")],
    references: fetchReferences("effect-basic-promise"),
    lines: [
      effectImport,
      blank,
      start,
      line("effect-basic-promise", "  const response = yield* Effect.tryPromise(() => fetch(url))"),
      ...end,
    ],
    focus: ["effect-start", "effect-basic-promise"],
  },
  {
    title: "Name the connection error",
    filename: "effect/fetch.ts",
    group: "effect-fetch",
    prose: [fetchProse, networkProse],
    explanation: networkProse.text,
    implication: "",
    docs: [api("tryPromise")],
    references: namedReferences,
    lines: [effectImport, networkImport, blank, ...namedLines, ...end],
    focus: ["effect-network"],
  },
  {
    title: "Check the HTTP response",
    filename: "effect/fetch.ts",
    group: "effect-fetch",
    prose: [fetchProse, networkProse, statusProse],
    explanation: statusProse.text,
    implication: "",
    docs: [api("fail")],
    references: checkedReferences,
    lines: checkedLines,
    focus: ["effect-http"],
  },
  {
    title: "Read the inferred type",
    filename: "effect/fetch.ts",
    group: "effect-fetch",
    prose: [fetchProse, networkProse, statusProse, inferredProse],
    explanation: inferredProse.text,
    implication: "",
    references: [...checkedReferences, { text: "get", line: "effect-start", symbol: "get" }],
    lines: checkedLines,
    focus: ["effect-start"],
  },
];
