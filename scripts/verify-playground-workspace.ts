import { Schema } from "effect";
import { browserSession, nativeInput } from "./playground-browser";

const origin = process.argv[2] ?? "https://hugo.localhost";
const session = `playground-workspace-${process.pid}`;
const browser = browserSession(session);
const snapshot = "day-03/10-effect-foreach";
const base = `${origin}/play/?snapshot=${snapshot}&from=4&tracking=preserved`;
const operation = "src/products/import-products.ts";
const activeFile = 'document.querySelector(".playground-tab[data-active]")?.dataset.path';
let input: Awaited<ReturnType<typeof nativeInput>> | undefined;

async function evaluate(script: string) {
  return browser("eval", `(() => { ${script} })()`);
}

async function check(name: string, script: string) {
  await evaluate(`${script}; return true;`);
  console.log(`✓ ${name}`);
}

async function waitForFile(path: string) {
  await browser(
    "wait",
    "--fn",
    `${activeFile} === ${JSON.stringify(path)} && new URL(location.href).searchParams.get("file") === ${JSON.stringify(path)}`,
  );
}

async function point(script: string) {
  const Point = Schema.Struct({ x: Schema.Number, y: Schema.Number });
  return Schema.decodeUnknownSync(Schema.fromJsonString(Point))(await evaluate(script));
}

async function click(selector: string) {
  const position = await point(`
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) throw new Error("Missing control");
    element.scrollIntoView({ block: "nearest" });
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  `);
  await input?.click(position.x, position.y);
}

async function wordPoint(word: string) {
  return point(`
    const line = [...document.querySelectorAll(".view-line")].find(element => new RegExp("\\\\b" + ${JSON.stringify(word)} + "\\\\b").test(element.textContent));
    if (!line) throw new Error("Missing visible symbol");
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let node;
    while (node = walker.nextNode()) {
      const start = node.textContent.indexOf(${JSON.stringify(word)});
      if (start < 0) continue;
      const range = document.createRange();
      range.setStart(node, start + 1);
      range.setEnd(node, start + 2);
      const rect = range.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    }
    throw new Error("Missing symbol text");
  `);
}

try {
  await browser("set", "viewport", "1440", "900");
  await browser("open", `${base}&file=${operation}&line=4&column=58`);
  await browser("wait", "--text", "TypeScript ready");
  input = await nativeInput(await browser("get", "cdp-url"), origin);
  await waitForFile(operation);
  await check(
    "deep links restore the file and cursor without losing origin parameters",
    `
    const query = new URL(location.href).searchParams;
    if (query.get("file") !== ${JSON.stringify(operation)} || query.get("line") !== "4" || query.get("column") !== "58") throw new Error("Wrong source location");
    if (query.get("from") !== "4" || query.get("tracking") !== "preserved") throw new Error("Origin parameters lost");
  `,
  );

  await input.key("F12", 123);
  await waitForFile("src/runtime.ts");
  console.log("✓ native F12 resolves a cross-file TypeScript definition");
  await check(
    "definitions open as tabs next to the file they came from",
    `
    const tabs = [...document.querySelectorAll(".playground-tab")].map(tab => tab.dataset.path);
    if (tabs.join() !== ${JSON.stringify(`${operation},src/runtime.ts`)}) throw new Error("Unexpected tabs: " + tabs.join());
  `,
  );
  await browser("back");
  await waitForFile(operation);
  await browser("forward");
  await waitForFile("src/runtime.ts");
  await browser("back");
  await waitForFile(operation);
  console.log("✓ native Back and Forward restore file navigation");

  const localSymbol = await wordPoint("importProduct");
  await input.modifier("Control", 17, true, 2);
  await input.move(localSymbol.x, localSymbol.y, 2);
  await browser("wait", "--fn", 'document.querySelector(".goto-definition-link") !== null');
  await input.click(localSymbol.x, localSymbol.y, 2);
  await input.modifier("Control", 17, false, 0);
  await waitForFile("src/runtime.ts");
  console.log("✓ native Ctrl-click follows an imported symbol");
  await browser("back");
  await waitForFile(operation);

  const librarySymbol = await wordPoint("forEach");
  await input.click(librarySymbol.x, librarySymbol.y);
  await input.key("F12", 123);
  await browser(
    "wait",
    "--fn",
    `${activeFile}?.startsWith("node_modules/effect/") && new URL(location.href).searchParams.get("file")?.startsWith("node_modules/effect/")`,
  );
  await check(
    "Effect definitions use the installed version and stay read-only",
    `
    const label = ${activeFile};
    if (!label.endsWith("Effect.d.ts")) throw new Error("Not an Effect definition");
    if (!document.querySelector(".playground-tab[data-active][data-readonly]")) throw new Error("Read-only tab not marked");
    if (!document.querySelector(".monaco-editor")) throw new Error("Editor missing");
  `,
  );
  await input.text("MUST_NOT_EDIT_DEPENDENCY");
  await check(
    "dependency definitions cannot be edited",
    `
    if ([...document.querySelectorAll(".view-line")].some(line => line.textContent.includes("MUST_NOT_EDIT_DEPENDENCY"))) throw new Error("Dependency was editable");
  `,
  );
  await browser("back");
  await waitForFile(operation);

  await click('.playground-tab[data-path="src/runtime.ts"] .playground-tab-open');
  await waitForFile("src/runtime.ts");
  await click('.playground-tab[data-path="src/runtime.ts"] .playground-tab-close');
  await browser(
    "wait",
    "--fn",
    `${activeFile}?.startsWith("node_modules/effect/") && new URL(location.href).searchParams.get("file")?.startsWith("node_modules/effect/")`,
  );
  await check(
    "closing the active tab opens its neighbour and keeps the rest",
    `
    const tabs = [...document.querySelectorAll(".playground-tab")].map(tab => tab.dataset.path);
    if (tabs.includes("src/runtime.ts") || tabs.length !== 2) throw new Error("Unexpected tabs: " + tabs.join());
  `,
  );
  await browser("back");
  await waitForFile("src/runtime.ts");
  await click(`.playground-tab[data-path=${JSON.stringify(operation)}] .playground-tab-open`);
  await waitForFile(operation);
  console.log("✓ tab switches are browser history entries");

  await input.key("p", 80, 2);
  await browser(
    "wait",
    "--fn",
    'document.querySelector("file-tree-container")?.shadowRoot?.activeElement?.matches("[data-file-tree-search-input]") === true',
  );
  await input.text("supplier");
  await input.key("Enter", 13);
  await waitForFile("simulation/supplier.ts");
  console.log("✓ Ctrl-P filters the Pierre tree and opens the chosen file");
  await browser("back");
  await waitForFile(operation);

  await input.key("End", 35, 2);
  await input.text("\nconst unsavedWorkspaceMarker = 1;\n");
  await check(
    "native text input edits the project model",
    `
    if (![...document.querySelectorAll(".view-line")].some(line => line.textContent.includes("unsavedWorkspaceMarker"))) throw new Error("Text did not reach the editor");
  `,
  );
  await input.key("F", 70, 2 | 8);
  await browser("wait", "--fn", 'document.activeElement?.id === "playground-project-query"');
  await browser("focus", `[aria-label="${operation} code editor"]`);
  await input.key("F", 70, 4 | 8);
  await browser("wait", "--fn", 'document.activeElement?.id === "playground-project-query"');
  console.log("✓ Cmd-Shift-F and Ctrl-Shift-F focus global content search from the editor");
  await browser("fill", "#playground-project-query", "unsavedWorkspaceMarker");
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".playground-search-summary")?.textContent === "1 result in 1 file"',
  );
  await check(
    "project search includes current unsaved editor contents",
    `
    if (!document.querySelector('.playground-result-file[title=${JSON.stringify(operation)}]')) throw new Error("Unsaved match missing");
  `,
  );
  await click(".playground-result");
  await waitForFile(operation);
  await check(
    "search results navigate to the matching URL position",
    `
    const query = new URL(location.href).searchParams;
    if (query.get("file") !== ${JSON.stringify(operation)} || Number(query.get("line")) < 8) throw new Error("Match position missing");
    if (query.get("q") !== "unsavedWorkspaceMarker") throw new Error("Search state lost");
  `,
  );

  await browser("reload");
  await browser("wait", "--text", "TypeScript ready");
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".playground-search-results")?.textContent.includes("unsavedWorkspaceMarker")',
  );
  console.log("✓ reload restores URL state and browser-saved edits");
  await browser("fill", "#playground-project-query", "[");
  await click('[aria-label="Use regular expression"]');
  await browser("wait", "--text", "Invalid regular expression.");
  await click('[aria-label="Use regular expression"]');
  await browser("fill", "#playground-project-query", "");

  await click('.playground-panel-tab[aria-pressed="false"]');
  await browser("wait", "--fn", 'document.querySelector("[data-play-toggle-files]")?.checkVisibility() === true');
  await click("[data-play-toggle-files]");
  await check(
    "one contextual folder control replaces the two old buttons",
    `
    const button = document.querySelector("[data-play-toggle-files]");
    if (button.getAttribute("aria-label") !== "Expand all folders") throw new Error("Wrong contextual action");
    if (document.querySelectorAll(".playground-file-actions button").length !== 1) throw new Error("Duplicate folder controls");
    if (getComputedStyle(button.querySelector("path")).transitionDuration === "0s") throw new Error("Icon transition missing");
  `,
  );
  await browser("set", "media", "dark", "reduced-motion");
  await check(
    "folder animation respects reduced motion",
    `
    const icon = document.querySelector(".playground-folder-chevron-upper");
    if (getComputedStyle(icon).transitionDuration !== "0s") throw new Error("Reduced motion ignored");
  `,
  );
  await browser("set", "viewport", "390", "844");
  await check(
    "workspace remains usable without horizontal page overflow on mobile",
    `
    if (document.documentElement.scrollWidth > innerWidth) throw new Error("Page overflows");
  `,
  );
} catch (error) {
  console.error(await browser("get", "url"));
  console.error(await evaluate(`return ${activeFile}`));
  throw error;
} finally {
  input?.close();
  await browser("close");
}
