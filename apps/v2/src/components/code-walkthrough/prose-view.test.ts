import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps } from "./component";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";
import { TYPE_DISMISS_EVENT } from "./type-dismissal";
import { tokenizeProse } from "./prose-view";
import { hoverText, normalizeHoverKey } from "./code-view";

it("normalizes encoded occurrence keys and safely ignores malformed identities", () => {
  expect(normalizeHoverKey("code:with:colons:2")).toBe("code:with:colons:2");
  expect(normalizeHoverKey("prose:code%3Awith%3Acolons%3A2:paragraph%3A%25%3A%CE%B1:3")).toBe(
    "code:with:colons:2",
  );
  for (const key of [
    null,
    "prose:line:1",
    "prose:line%3A1:scope",
    "prose:line%3A1:scope:1:extra",
    "prose:line%3A1:scope:-1",
    "prose:line%3A1:scope:1.5",
    "prose:line%3A1:scope:9007199254740992",
    "prose:line%3A1:scope:01",
    "prose:%E0%A4:scope:1",
    "prose:line%3A1:%ZZ:1",
    "prose::scope:1",
    "prose:line%3A1::1",
  ]) {
    expect(normalizeHoverKey(key)).toBeUndefined();
  }
});

it("binds every exact identifier with Unicode, dollar and underscore boundaries", () => {
  const text = "get target forget getValue $get get$ _get get_ αget getα 𐐀get get𐐀 (get), get.";
  expect(tokenizeProse(text, [{ text: "get", key: "line:1" }])).toEqual([
    { text: "get", key: "line:1" },
    { text: " target forget getValue $get get$ _get get_ αget getα 𐐀get get𐐀 (" },
    { text: "get", key: "line:1" },
    { text: "), " },
    { text: "get", key: "line:1" },
    { text: "." },
  ]);
});

it("prefers the longest literal term when references overlap", () => {
  expect(
    tokenizeProse("Effect.tryPromise and Effect", [
      { text: "Effect", key: "short:0" },
      { text: "Effect.tryPromise", key: "long:2" },
    ]),
  ).toEqual([
    { text: "Effect.tryPromise", key: "long:2" },
    { text: " and " },
    { text: "Effect", key: "short:0" },
  ]);
});

it("leaves unreferenced and unsafe input literal, including regex metacharacters", () => {
  const text = '<script>alert("get")</script> .* [get]';
  expect(tokenizeProse(text, [])).toEqual([{ text }]);
  expect(tokenizeProse(text, [{ text: ".*", key: "literal:0" }])).toEqual([
    { text: '<script>alert("get")</script> ' },
    { text: ".*", key: "literal:0" },
    { text: " [get]" },
  ]);
  expect(tokenizeProse("forget", [{ text: "get", key: "get:0" }])).toEqual([{ text: "forget" }]);
  expect(tokenizeProse("", [{ text: "", key: "empty:0" }])).toEqual([]);
});

const source: SourceFrame = {
  title: "A typed result",
  filename: "result.ts",
  explanation: "Read the request.",
  implication: "The output stays typed.",
  prose: [
    { id: "typed-result", text: "Read the request." },
    { id: "latest", text: "The authored current paragraph stays current." },
  ],
  lines: [
    { id: "value", text: "const value = 1" },
    { id: "result", text: "const result = value" },
  ],
  references: [
    { text: "request", line: "result", symbol: "result" },
    { text: "output", line: "result", symbol: "result" },
  ],
  focus: ["value"],
};

it.effect("lets a prose reference explain a literal while pointing at the line it affects", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => {
      const { prose: _prose, ...base } = source;
      return compile("Annotated literal", [
        {
          ...base,
          explanation: "The request returns 503.",
          implication: "",
          references: [
            {
              text: "503",
              line: "result",
              symbol: "result",
              note: "503 is not ok.",
            },
          ],
        },
      ]);
    });
    const frame = props.frames[0];
    const reference = frame.references?.find(({ text }) => text === "503");
    if (!reference) {
      throw new Error("Missing compiled note reference");
    }
    const proseKey = `prose:${encodeURIComponent(reference.key)}:explanation:0`;
    expect(hoverText(frame, proseKey)).toBe("503 is not ok.");
    expect(hoverText(frame, reference.key)).toBe(
      frame.lines.find(({ id }) => id === "result")?.tokens.find(({ text }) => text === "result")
        ?.hover,
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.focus(L.role("button", { name: "Type info for 503" }));
    scene.expect(Locator.attr("id", "walkthrough-type-tooltip")).toHaveText("503 is not ok.");
  }),
);

it.effect("prose focus and taps share compiler info but keep the tooltip anchored in prose", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Prose types", [source]));
    const frame = props.frames[0];
    const reference = frame.references?.find(({ text }) => text === "request");
    const token = frame.lines
      .find(({ id }) => id === "result")
      ?.tokens.find(({ text }) => text === "result");
    if (!reference || !token?.hover) {
      throw new Error("Missing compiled reference");
    }
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const request = L.role("button", { name: "Type info for request" });
    const output = L.role("button", { name: "Type info for output" });
    const code = Locator.attr("data-hover-key", reference.key);
    const requestKey = `prose:${encodeURIComponent(reference.key)}:paragraph%3Atyped-result:1`;
    const tooltip = Locator.attr("id", "walkthrough-type-tooltip");
    const highlighted = Locator.attr("class", "walkthrough-line is-visible is-highlighted");
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.expect(highlighted).toHaveText("1const value = 1;");
    scene.focus(request);
    scene.expect(tooltip).toHaveText(token.hover);
    scene.expect(request).toHaveAttribute("data-hover-key", requestKey);
    scene.expect(request).toHaveAttribute("aria-describedby", "walkthrough-type-tooltip");
    scene
      .expect(request)
      .toHaveAttribute("class", "walkthrough-hover walkthrough-prose-hover is-active");
    scene.expect(code).toHaveAttribute("class", "walkthrough-hover is-referenced");
    scene.expect(highlighted).toHaveText("2const result = value;");
    scene
      .expect(Locator.attr("data-prose-id", "latest"))
      .toHaveAttribute(
        "class",
        "walkthrough-explanation walkthrough-prose-paragraph is-current is-dimmed",
      );
    scene.fireCustomEvent(TYPE_DISMISS_EVENT, { detail: reference.key });
    scene.expect(tooltip).toHaveText(token.hover);
    scene.fireCustomEvent(TYPE_DISMISS_EVENT, { detail: requestKey });
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.expect(highlighted).toHaveText("1const value = 1;");
    scene.fire(request, "pointerenter", { pointerType: "touch" });
    scene.expectIgnored();
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.fire(request, "pointerenter", { pointerType: "mouse" });
    scene.expect(tooltip).toHaveText(token.hover);
    scene.fire(request, "pointerleave", { pointerType: "mouse" });
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.fire(output, "click", { pointerType: "touch" });
    scene.expect(tooltip).toHaveText(token.hover);
    scene.fire(output, "pointerleave", { pointerType: "touch" });
    scene.expectIgnored();
    scene.expect(tooltip).toHaveText(token.hover);
    scene.keydown(L.role("region", { name: "Prose types" }), "Escape");
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.click(code);
    scene.expect(code).toHaveAttribute("class", "walkthrough-hover is-active");
    scene.expect(tooltip).toHaveText(token.hover);
    scene.expect(highlighted).toHaveText("1const value = 1;");
  }),
);

it.effect("keeps repeated symbols and aliases anchored to exactly the interacted occurrence", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Repeated types", [
        {
          ...source,
          prose: [
            { id: "first", text: "Read the request." },
            { id: "second:%α", text: "request and request." },
          ],
        },
      ]),
    );
    const frame = props.frames[0];
    const reference = frame.references?.find(({ text }) => text === "request");
    if (!reference) {
      throw new Error("Missing compiled reference");
    }
    const encoded = encodeURIComponent(reference.key);
    const firstKey = `prose:${encoded}:paragraph%3Afirst:1`;
    const secondKey = `prose:${encoded}:paragraph%3Asecond%3A%25%CE%B1:0`;
    const thirdKey = `prose:${encoded}:paragraph%3Asecond%3A%25%CE%B1:2`;
    const outputKey = `prose:${encoded}:implication:1`;
    const first = Locator.attr("data-hover-key", firstKey);
    const second = Locator.attr("data-hover-key", secondKey);
    const third = Locator.attr("data-hover-key", thirdKey);
    const output = Locator.attr("data-hover-key", outputKey);
    const code = Locator.attr("data-hover-key", reference.key);
    const active = Locator.attr("class", "walkthrough-hover walkthrough-prose-hover is-active");
    const tooltip = Locator.attr("id", "walkthrough-type-tooltip");
    const info = hoverText(frame, reference.key);
    expect(info).toBeDefined();
    expect(hoverText(frame, "prose:%ZZ:scope:1")).toBeUndefined();
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.click(second);
    scene.expect(active).toHaveCount(1);
    scene.expect(second).toHaveAttribute("aria-describedby", "walkthrough-type-tooltip");
    scene.expect(first).toHaveAttribute("class", "walkthrough-hover walkthrough-prose-hover");
    scene.expect(third).toHaveAttribute("class", "walkthrough-hover walkthrough-prose-hover");
    scene.expect(output).toHaveAttribute("class", "walkthrough-hover walkthrough-prose-hover");
    scene.expect(code).toHaveAttribute("class", "walkthrough-hover is-referenced");
    scene.expect(tooltip).toHaveText(info ?? "");
    scene.focus(third);
    scene.expect(active).toHaveCount(1);
    scene.expect(third).toHaveAttribute("aria-describedby", "walkthrough-type-tooltip");
    scene.expect(second).toHaveAttribute("class", "walkthrough-hover walkthrough-prose-hover");
    scene.expect(tooltip).toHaveText(info ?? "");
    scene.fireCustomEvent(TYPE_DISMISS_EVENT, { detail: secondKey });
    scene.expect(active).toHaveCount(1);
    scene.click(output);
    scene.expect(active).toHaveCount(1);
    scene.expect(output).toHaveAttribute("aria-describedby", "walkthrough-type-tooltip");
    scene.expect(third).toHaveAttribute("class", "walkthrough-hover walkthrough-prose-hover");
    scene.expect(tooltip).toHaveText(info ?? "");
    scene.fireCustomEvent(TYPE_DISMISS_EVENT, { detail: outputKey });
    scene.expect(active).toHaveCount(0);
    scene.expect(tooltip).toHaveAttribute("hidden", "");
  }),
);

it.effect("binds explanation text without cumulative prose and ignores undeclared terms", () =>
  Effect.gen(function* () {
    const { prose: _prose, ...withoutProse } = source;
    const props = yield* Effect.promise(() => compile("Explanation types", [withoutProse]));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.expect(L.role("button", { name: "Type info for request" })).toHaveCount(1);
    scene.expect(L.role("button", { name: "Type info for output" })).toHaveCount(1);
    scene.expect(L.role("button", { name: "Type info for typed" })).toHaveCount(0);
  }),
);

it.effect("renders backtick terms as safe inline code while preserving compiler hovers", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Inline code", [
        {
          ...source,
          prose: [
            {
              id: "inline",
              text: "Use `request`, then `yield*` instead of `await`. `<script>` stays text.",
            },
          ],
        },
      ]),
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const inline = Locator.attr("class", "walkthrough-inline-code");
    scene.expect(inline).toHaveCount(4);
    scene.expect(Locator.text("`yield*`")).toHaveCount(0);
    scene.expect(Locator.text("<script>")).toExist();
    scene.click(L.role("button", { name: "Type info for request" }));
    scene.expect(Locator.attr("id", "walkthrough-type-tooltip")).toHaveText("result: 1");
    scene.expect(inline).toHaveCount(4);
  }),
);
