import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { attachHovers, compile } from "./compile";
import { day01Frames, day01HoverSymbols } from "./day-01";
import { computeHovers } from "./hover-types";
import { SHARED_SOURCE } from "./hover-types";
import exampleSource from "./custom-retry-example.ts?raw";
import { format } from "oxfmt";
import { formatSource } from "./format-source";

async function formattedCode(source: string) {
  const result = await format("walkthrough.ts", source, { printWidth: 80 });
  expect(result.errors).toEqual([]);
  return result.code.trimEnd();
}

function byTitle<A extends { readonly title: string }>(frames: ReadonlyArray<A>, title: string): A {
  const frame = frames.find((frame) => frame.title === title);
  if (!frame) {
    throw new Error(`Missing lesson frame: ${title}`);
  }
  return frame;
}

const fetchTitles = [
  "Regular TypeScript fetch",
  "Check the response",
  "Handle a failed connection",
];
const retryTitles = [
  "Wrap the request in a retry loop",
  "Filter retryable failures",
  "Cap the loop at three retries",
  "Space the retries out",
];
const customTitles = [
  "Name the configurable retry options",
  "Choose which errors to retry",
  "Choose the delay callback",
  "Implement the generic retry operation",
  "Choose GET and full jitter at the caller",
];
const scheduleTitles = [
  "Start the backoff at 250ms",
  "Randomize each delay",
  "Stop after three retries",
];
const effectFetchTitles = [
  "Use fetch inside Effect",
  "Name the connection error",
  "Check the HTTP response",
  "Read the inferred type",
];

const hoversIn = (frame: {
  readonly lines: ReadonlyArray<{
    readonly tokens: ReadonlyArray<{ readonly text: string; readonly hover?: string | undefined }>;
  }>;
}) => frame.lines.flatMap((line) => line.tokens.flatMap((token) => (token.hover ? [token] : [])));

it("attaches compiler hovers from the installed TypeScript to the exact identifiers", async () => {
  const walkthrough = await compile("Fetch and retry", day01Frames, day01HoverSymbols);
  const types = (title: string) =>
    hoversIn(byTitle(walkthrough.frames, title)).map((token) => token.hover);

  for (const title of [
    "Define the shared failures",
    "Filter retryable failures",
    "Choose GET and full jitter at the caller",
    "Compose them at the call site",
  ]) {
    const predicate = types(title).find((type) =>
      type?.startsWith("retryable: (cause: unknown) => boolean"),
    );
    expect(predicate).toContain(
      "\n\nReturns true for NetworkError or HttpError with status 502, 503, or 504.",
    );
    expect(predicate).toContain("Returns false for all other causes.");
  }
  for (const title of fetchTitles) {
    expect(types(title)).toContain("get: (url: string) => Promise<Response>");
    expect(types(title)).not.toContain("getWithRetry: (url: string) => Promise<Response>");
  }
  for (const title of retryTitles) {
    expect(types(title)).toContain("getWithRetry: (url: string) => Promise<Response>");
  }
  expect(types("Use fetch inside Effect")).toContain(
    "get: (url: string) => Effect<Response, UnknownError, never>",
  );
  expect(types("Use fetch inside Effect")).toContain(
    "tryPromise(…): Effect<Response, UnknownError, never>",
  );
  expect(types("Name the connection error")).toContain(
    "get: (url: string) => Effect<Response, NetworkError, never>",
  );
  expect(types("Name the connection error")).toContain(
    "tryPromise(…): Effect<Response, NetworkError, never>",
  );
  expect(types("Check the HTTP response")).toContain("fail(…): Effect<never, HttpError, never>");
  for (const title of ["Check the HTTP response", "Read the inferred type"]) {
    const getHover = types(title).find((type) => type?.startsWith("get:"));
    expect(getHover).toContain("get: (url: string) => Effect<Response, NetworkError, never>");
    expect(getHover).toContain(
      "HttpError structurally fits NetworkError, so TypeScript simplifies their error union to NetworkError.",
    );
    expect(types(title)).toContain("ok: boolean");
  }
  expect(types("Stop after three retries")).toContain(
    "retryPolicy: Schedule<Duration, unknown, never, never>",
  );
  expect(types("Compose them at the call site")).toContain(
    "request: Effect<Response, NetworkError, never>",
  );
  expect(types("Compose them at the call site")).toContain(
    "retry(…): <A, R>(self: Effect<A, NetworkError, R>) => Effect<A, NetworkError, R>",
  );
  expect(types("Implement the generic retry operation")).toContain(
    "withRetry: <A>(operation: () => Promise<A>, options: RetryOptions) => Promise<A>",
  );
  expect(types("Choose GET and full jitter at the caller")).toContain("response: Response");
  for (const frame of walkthrough.frames) {
    for (const token of hoversIn(frame)) {
      expect(token.hover?.startsWith(`${token.text}`)).toBe(true);
      expect(day01HoverSymbols).toContain(token.text);
    }
  }
}, 60_000);

it("fails the build instead of hiding compiler errors in a snippet", async () => {
  const frame = byTitle(day01Frames, "Define the shared failures");
  await expect(
    compile(
      "Broken types",
      [{ ...frame, lines: [{ id: "bad", text: 'const total: number = "three"' }], focus: [] }],
      ["total"],
    ),
  ).rejects.toThrow("do not type-check");
}, 60_000);

it("requires authored imports even when hovers are not requested", async () => {
  const frame = byTitle(day01Frames, "Compose them at the call site");
  expect(frame.lines.map((line) => line.text)).toContain(
    'import { NetworkError, HttpError, retryable } from "../shared/errors"',
  );
  for (const symbol of ["NetworkError", "HttpError", "retryable"]) {
    const imports = ["NetworkError", "HttpError", "retryable"]
      .filter((name) => name !== symbol)
      .join(", ");
    const lines = frame.lines.map((line) =>
      line.id === "retry-errors-import"
        ? { ...line, text: `import { ${imports} } from "../shared/errors"` }
        : line,
    );
    await expect(compile("Missing import", [{ ...frame, lines }])).rejects.toThrow(symbol);
  }
}, 60_000);

it("compiles each retry-loop snapshot with only its newly introduced decision highlighted", async () => {
  const frames = retryTitles.map((title) => byTitle(day01Frames, title));
  const walkthrough = await compile("Build the loop without running it", frames);
  const codes = walkthrough.frames.map((frame) => frame.code);
  const loop = codes[0] ?? "";
  expect(loop).toContain("for (let attempt = 0; ; attempt++) {");
  expect(loop).toContain("} catch (error) {");
  expect(loop).not.toContain("retryable");
  expect(loop).not.toContain("attempt === 3");
  expect(loop).not.toContain("setTimeout");
  expect(frames[0]?.explanation).toContain("There is no retry limit or delay yet.");
  expect(frames[0]?.focus).toEqual(["loop", "try", "catch"]);

  const filtered = codes[1] ?? "";
  expect(filtered).toBe(
    await formattedCode(
      loop
        .replace(
          'import { NetworkError, HttpError } from "../shared/errors"',
          'import { NetworkError, HttpError, retryable } from "../shared/errors"',
        )
        .replace(
          "    } catch (error) {",
          "    } catch (error) {\n      if (!retryable(error)) throw error",
        ),
    ),
  );
  expect(frames[1]?.explanation).toContain("Throw the other failures back to the caller.");
  expect(frames[1]?.focus).toEqual(["filter"]);
  const bounded = codes[2] ?? "";
  expect(bounded).toBe(
    await formattedCode(
      filtered.replace(
        "      if (!retryable(error)) throw error",
        "      if (!retryable(error)) throw error\n      if (attempt === 3) throw error",
      ),
    ),
  );
  expect(frames[2]?.focus).toEqual(["stop"]);
  const final = codes[3] ?? "";
  expect(final).toBe(
    await formattedCode(
      bounded.replace(
        "      if (attempt === 3) throw error",
        "      if (attempt === 3) throw error\n      const delay = Math.random() * 250 * 2 ** attempt\n      await new Promise((resolve) => setTimeout(resolve, delay))",
      ),
    ),
  );
  expect(frames[3]?.focus).toEqual(["delay", "sleep"]);
  expect(final).not.toContain(".json()");
  expect(SHARED_SOURCE).toContain("cause instanceof NetworkError ||");
  expect(SHARED_SOURCE).toContain(
    "(cause instanceof HttpError && [502, 503, 504].includes(cause.status))",
  );
}, 60_000);

it("compiles the actual configurable helper source and a self-contained GET caller", async () => {
  const frames = customTitles.map((title) => byTitle(day01Frames, title));
  const walkthrough = await compile("A configurable API", frames);
  const budgetOptions = byTitle(walkthrough.frames, "Name the configurable retry options").code;
  expect(budgetOptions).toContain("readonly retries: number");
  expect(budgetOptions).not.toContain("shouldRetry");
  expect(budgetOptions).not.toContain("delay");
  const options = byTitle(walkthrough.frames, "Choose the delay callback").code;
  expect(options).toBe(exampleSource.slice(0, exampleSource.indexOf("\n\n")).trimEnd());
  expect(byTitle(walkthrough.frames, "Implement the generic retry operation").code).toBe(
    await formattedCode(exampleSource),
  );
  const caller = byTitle(walkthrough.frames, "Choose GET and full jitter at the caller").code;
  expect(caller).toContain(await formattedCode(exampleSource));
  expect(caller).toContain("async function get(url: string): Promise<Response>");
  expect(caller).toContain('fetch(url, { method: "GET" })');
  expect(caller).toContain('() => get("/api/products")');
  expect(caller).toContain("retries: 3,");
  expect(caller).toContain("shouldRetry: retryable,");
  expect(caller).toContain("delay: (retryIndex) => Math.random() * 250 * 2 ** retryIndex");
  expect(caller).toContain(");\nconst products = await response.json()");
  expect(caller).not.toContain("declare ");
  const sourceCaller = byTitle(day01Frames, "Choose GET and full jitter at the caller");
  for (const symbol of ["NetworkError", "HttpError", "retryable"]) {
    const imports = ["NetworkError", "HttpError", "retryable"]
      .filter((name) => name !== symbol)
      .join(", ");
    await expect(
      compile("Caller needs its imports", [
        {
          ...sourceCaller,
          lines: sourceCaller.lines.map((line) =>
            line.id === "custom-imports"
              ? { ...line, text: `import { ${imports} } from "../shared/errors"` }
              : line,
          ),
        },
      ]),
    ).rejects.toThrow(symbol);
  }
}, 60_000);

it("introduces Effect fetch one decision at a time with real source reference targets", async () => {
  const frames = effectFetchTitles.map((title) => byTitle(day01Frames, title));
  const walkthrough = await compile("One Effect attempt", frames, day01HoverSymbols);
  const basic = byTitle(walkthrough.frames, "Use fetch inside Effect").code;
  expect(basic).toContain("Effect.fnUntraced(function* (url: string)");
  expect(basic).toContain("yield* Effect.tryPromise(() => fetch(url))");
  expect(basic).not.toContain("catch:");
  expect(basic).not.toContain("response.ok");
  expect(basic).not.toContain("../shared/errors");
  expect(frames[0]?.focus).toEqual(["effect-start", "effect-basic-promise"]);
  const named = byTitle(walkthrough.frames, "Name the connection error").code;
  expect(named).toContain('import { NetworkError } from "../shared/errors"');
  expect(named).toContain('catch: (cause) => new NetworkError("Fetch failed", { cause })');
  expect(named).not.toContain("response.ok");
  expect(named).not.toContain("HttpError");
  expect(frames[1]?.focus).toEqual(["effect-network"]);
  const checked = byTitle(walkthrough.frames, "Check the HTTP response").code;
  expect(checked).toContain('import { NetworkError, HttpError } from "../shared/errors"');
  expect(checked).toContain(
    "if (!response.ok) return yield* Effect.fail(new HttpError(response.status))",
  );
  expect(frames[2]?.focus).toEqual(["effect-http"]);
  expect(byTitle(walkthrough.frames, "Read the inferred type").code).toBe(checked);
  expect(frames[3]?.focus).toEqual(["effect-start"]);
  for (const frame of frames) {
    const compiled = byTitle(walkthrough.frames, frame.title);
    const prose = [
      ...(frame.prose ?? []).map(({ text }) => text),
      frame.explanation,
      frame.implication,
    ].join("\n");
    for (const reference of (await formatSource(frame)).references ?? []) {
      expect(prose).toContain(reference.text);
      const target = compiled.lines.find(({ id }) => id === reference.line);
      expect(target?.tokens.some((token) => token.text === reference.symbol && token.hover)).toBe(
        true,
      );
    }
  }
}, 60_000);

it("focuses shared declarations and the predicate rather than documentation line offsets", () => {
  const shared = byTitle(day01Frames, "Define the shared failures");
  const focused = shared.lines.filter((line) => shared.focus.includes(line.id));
  expect(focused.map((line) => line.text.trim())).toEqual([
    "export class NetworkError extends Error {}",
    "export class HttpError extends Error {",
    "export const retryable = (cause: unknown): boolean =>",
    "cause instanceof NetworkError ||",
    "(cause instanceof HttpError && [502, 503, 504].includes(cause.status))",
  ]);
});

it.effect(
  "returns typed diagnostics and can run the real compiler again after failure",
  () =>
    Effect.gen(function* () {
      const failure = yield* computeHovers([
        { code: "const failure = new NetworkError()", symbols: ["failure"] },
      ]).pipe(Effect.flip);
      expect(failure._tag).toBe("CompilerFailure");
      expect(failure.operation).toBe("validate snippets");
      expect(failure.message).toContain("Cannot find name 'NetworkError'");

      const request = computeHovers([
        {
          code: 'import { HttpError } from "../shared/errors"\nconst failure = new HttpError(503)',
          symbols: ["failure"],
        },
      ]);
      for (let attempt = 0; attempt < 2; attempt++) {
        const hovers = yield* request;
        expect(hovers[0]).toContainEqual({
          line: 1,
          start: 6,
          end: 13,
          type: "failure: HttpError",
        });
      }
    }),
  60_000,
);

it.effect(
  "keeps frame declarations isolated and permits empty text-only frames",
  () =>
    Effect.gen(function* () {
      expect(
        yield* computeHovers([
          { code: "", symbols: [] },
          { code: "const total = 1", symbols: ["total"] },
          { code: 'const total = "one"', symbols: ["total"] },
        ]),
      ).toEqual([
        [],
        [{ line: 0, start: 6, end: 11, type: "total: 1" }],
        [{ line: 0, start: 6, end: 11, type: 'total: "one"' }],
      ]);

      const failure = yield* computeHovers([
        { code: "class NetworkError extends Error {}", symbols: [] },
        { code: "const failure = new NetworkError()", symbols: [] },
      ]).pipe(Effect.flip);
      expect(failure.operation).toBe("validate snippets");
      expect(failure.message).toContain("Cannot find name 'NetworkError'");
    }),
  60_000,
);

it("rejects Effect APIs without authored package imports", async () => {
  const frame = byTitle(day01Frames, "Use fetch inside Effect");
  await expect(
    compile("Missing Effect", [
      {
        ...frame,
        lines: frame.lines.filter((line) => line.id !== "effect-fetch-import"),
      },
    ]),
  ).rejects.toThrow("Cannot find name 'Effect'");
}, 60_000);

it("compiles text-only frames and preserves their authored points", async () => {
  const walkthrough = await compile(
    "Context",
    [
      {
        title: "Before the code",
        filename: "",
        explanation: "One request, two implementations.",
        implication: "Compare the same retry behavior.",
        points: ["Four attempts at most", "Only transient failures are retried"],
        lines: [],
        focus: [],
      },
    ],
    day01HoverSymbols,
  );
  expect(walkthrough.frames[0]).toMatchObject({
    filename: "",
    code: "",
    lines: [],
    focus: [],
    points: ["Four attempts at most", "Only transient failures are retried"],
  });
}, 60_000);

it("splits highlighted tokens at hover boundaries without changing the text", () => {
  const tokens = attachHovers(
    [
      { text: "  const ", light: "a", dark: "A" },
      { text: "get", light: "b", dark: "B" },
      { text: " = x", light: "c", dark: "C" },
    ],
    [{ line: 0, start: 8, end: 11, type: "get: string" }],
  );
  expect(tokens.map((token) => token.text).join("")).toBe("  const get = x");
  expect(tokens.filter((token) => token.hover)).toEqual([
    { text: "get", light: "b", dark: "B", hover: "get: string" },
  ]);
});

it("formats authored frames before highlighting without changing their meaning", async () => {
  const walkthrough = await compile("Fetch and retry", day01Frames);
  expect(walkthrough.frames).toHaveLength(day01Frames.length);
  for (const [index, frame] of walkthrough.frames.entries()) {
    expect(frame.code).toBe(
      await formattedCode(day01Frames[index]?.lines.map((line) => line.text).join("\n") ?? ""),
    );
    expect(
      frame.lines.map((line) => line.tokens.map((token) => token.text).join("")).join("\n"),
    ).toBe(frame.code);
  }
  const bare = byTitle(walkthrough.frames, "Regular TypeScript fetch").code;
  const checked = byTitle(walkthrough.frames, "Check the response").code;
  const caught = byTitle(walkthrough.frames, "Handle a failed connection").code;
  expect(bare).toContain("async function get(url: string): Promise<Response>");
  expect(bare).toContain("return await fetch(url)");
  expect(bare).not.toContain("response.ok");
  expect(bare).not.toContain("catch");
  expect(bare).not.toContain("import");
  expect(checked).toContain('import { HttpError } from "../shared/errors"');
  expect(checked).toContain("if (!response.ok) throw new HttpError(response.status)");
  expect(checked).toContain("return response");
  expect(checked).not.toContain("catch");
  expect(checked).not.toContain("NetworkError");
  expect(caught).toContain('import { NetworkError, HttpError } from "../shared/errors"');
  expect(caught).toContain("fetch(url).catch((cause: unknown) => {");
  expect(caught).toContain('throw new NetworkError("Fetch failed", { cause })');
  expect(caught).toContain("if (!response.ok) throw new HttpError(response.status)");
  for (const { titles, group } of [
    { titles: fetchTitles, group: "plain-fetch" },
    { titles: retryTitles, group: "plain-retry" },
    { titles: customTitles, group: "custom-retry" },
    { titles: effectFetchTitles, group: "effect-fetch" },
    { titles: scheduleTitles, group: "retry-policy" },
  ]) {
    let previous: ReadonlyArray<{ readonly id: string; readonly text: string }> = [];
    for (const [index, title] of titles.entries()) {
      const frame = byTitle(walkthrough.frames, title);
      expect(frame.group).toBe(group);
      expect(frame.prose).toHaveLength(index + 1);
      expect(frame.explanation).toBe(frame.prose?.at(-1)?.text);
      expect(frame.prose?.slice(0, -1)).toEqual(previous);
      previous = frame.prose ?? [];
    }
  }
  const limited = byTitle(walkthrough.frames, "Stop after three retries");
  expect(limited.focus).toEqual(["limit"]);
  expect(limited.code).toContain("Schedule.upTo({ times: 3 })");
  expect(limited.code).toContain("Random.nextBetween(0, Duration.toMillis(duration))");
  expect(limited.code).not.toContain("Effect.map(Random.next");
  expect(limited.code).not.toContain("const get");
  expect(limited.code).not.toContain("../shared/errors");
  expect(byTitle(walkthrough.frames, "Compose them at the call site").code).toContain(
    "Effect.retry({ schedule: retryPolicy, while: retryable })",
  );
  expect(byTitle(walkthrough.frames, "Change one caller, not the request").code).toContain(
    "Effect.retry({ times: 1, while: retryable })",
  );
});

it("rejects broken annotation targets and unstable line identities", async () => {
  const frame = byTitle(day01Frames, "Define the shared failures");
  await expect(compile("Broken focus", [{ ...frame, focus: ["missing"] }])).rejects.toThrow(
    "Missing focus target",
  );
  await expect(
    compile("Duplicate", [
      {
        ...frame,
        lines: [
          { id: "same", text: "a" },
          { id: "same", text: "a" },
        ],
      },
    ]),
  ).rejects.toThrow("Duplicate line");
  await expect(
    compile("Unstable", [
      { ...frame, lines: [{ id: "same", text: "a" }], focus: [] },
      { ...frame, lines: [{ id: "same", text: "b" }], focus: [] },
    ]),
  ).rejects.toThrow("changes text");
  await expect(compile("Empty", [])).rejects.toThrow();
});

it("rejects duplicate paragraphs and changing paragraph identities", async () => {
  const frame = byTitle(day01Frames, "Regular TypeScript fetch");
  const paragraph = { id: "paragraph", text: "Fetch returns a Response." };
  await expect(
    compile("Duplicate prose", [{ ...frame, prose: [paragraph, paragraph] }]),
  ).rejects.toThrow("Duplicate paragraph");
  await expect(
    compile("Unstable prose", [
      { ...frame, prose: [paragraph] },
      { ...frame, prose: [{ ...paragraph, text: "Fetch rejects on a lost connection." }] },
    ]),
  ).rejects.toThrow("Paragraph paragraph changes text");
});
