import { day02Frames } from "../apps/v2/src/components/code-walkthrough/day-02";

const origin = process.argv[2] ?? "https://hugo.localhost";
const day2 = `${origin}/effect-pilled-day-2-cancellation/`;
const session = `cancellation-check-${process.pid}`;

async function browser(...args: ReadonlyArray<string>) {
  const child = Bun.spawn(["agent-browser", "--session", session, ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [output, error, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exit !== 0) {
    throw new Error(`${args[0]} failed: ${output}\n${error}`);
  }
  return output;
}

async function check(name: string, script: string) {
  await browser("eval", `(() => { ${script}; return ${JSON.stringify(name)}; })()`);
  console.log(`✓ ${name}`);
}

async function settled() {
  await browser(
    "wait",
    "--timeout",
    "15000",
    "--fn",
    `document.querySelector(".walkthrough-outcome") !== null`,
  );
}

async function open(step: number) {
  await browser("open", `${day2}?step=${step}`);
  await browser("wait", "--fn", `document.querySelector(".code-walkthrough") !== null`);
  await browser(
    "eval",
    'document.querySelector(".walkthrough-transport-button.is-ready")?.click()',
  );
}

function stepOf(title: string) {
  const index = day02Frames.findIndex((frame) => frame.title === title);
  if (index === -1) {
    throw new Error(`No Day 2 step titled "${title}"`);
  }
  return index + 1;
}

async function firstPaint() {
  const hold = `${Bun.env.TMPDIR ?? "/tmp"}/cancellation-check-hold-${process.pid}.js`;
  await Bun.write(
    hold,
    `(() => {
      const define = customElements.define.bind(customElements);
      customElements.define = (name, ctor, options) => {
        if (name !== "code-walkthrough-player") return define(name, ctor, options);
        window.releaseWalkthrough = () => define(name, ctor, options);
      };
    })();`,
  );
  const paint = `cancellation-paint-${process.pid}`;
  const run = async (...args: ReadonlyArray<string>) => {
    const child = Bun.spawn(["agent-browser", "--session", paint, "--init-script", hold, ...args], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const output = await new Response(child.stdout).text();
    if ((await child.exited) !== 0) {
      throw new Error(`${args[0]} failed: ${output}\n${await new Response(child.stderr).text()}`);
    }
    return output;
  };
  const expect = async (name: string, script: string) => {
    await run("eval", `(() => { ${script}; return true; })()`);
    console.log(`✓ ${name}`);
  };
  try {
    await run("set", "viewport", "1440", "900");
    await run("set", "media", "dark");
    await run("open", `${day2}?step=${fetchOnlyWait}`);
    await expect(
      "before the player mounts, the page paints a quiet theme panel, not the fallback list",
      `const player = document.querySelector("code-walkthrough-player");
      const fallback = player.querySelector(".walkthrough-fallback");
      if (customElements.get("code-walkthrough-player")) throw new Error("mounted too early to observe");
      if (getComputedStyle(fallback).visibility !== "hidden" || fallback.getBoundingClientRect().height !== 0) throw new Error("fallback painted");
      if (player.scrollHeight > player.clientHeight) throw new Error("hidden fallback still scrolls");
      const header = getComputedStyle(document.querySelector(".walkthrough-post-header")).backgroundColor;
      if (getComputedStyle(player).backgroundColor !== header) throw new Error("player background differs from the theme panel")`,
    );
    await run("eval", "window.releaseWalkthrough()");
    await run("wait", "--fn", `document.querySelector(".code-walkthrough") !== null`);
    await expect(
      "after mounting, the restored step renders directly",
      `if (document.querySelector(".walkthrough-fallback")) throw new Error("fallback left behind");
      if (new URL(location.href).searchParams.get("step") !== "${fetchOnlyWait}") throw new Error(location.href)`,
    );
    await run("open", `${day2}?step=${fetchOnlyWait}`);
    await run(
      "eval",
      `document.querySelector("code-walkthrough-player").setAttribute("data-mount-failed", "")`,
    );
    await expect(
      "a failed mount shows the fallback straight away",
      `const fallback = document.querySelector(".walkthrough-fallback");
      if (getComputedStyle(fallback).visibility !== "visible" || fallback.getBoundingClientRect().height < 100) throw new Error("fallback hidden")`,
    );
    await run("open", `${day2}?step=${fetchOnlyWait}`);
    await run("wait", "6500");
    await expect(
      "a player that never mounts reveals the fallback after the grace period",
      `const fallback = document.querySelector(".walkthrough-fallback");
      if (getComputedStyle(fallback).visibility !== "visible" || fallback.getBoundingClientRect().height < 100) throw new Error("fallback still hidden")`,
    );
  } finally {
    await run("close").catch(() => undefined);
    await Bun.file(hold).delete();
  }
}

const originalWait = stepOf("Scenario: user leaves during the 3s sleep");
const fetchOnlyWait = stepOf("Scenario: user leaves during the sleep, signal on fetch only");
const correctedWait = stepOf("Scenario: user leaves during the sleep, signal on sleep too");

const runs = [
  {
    step: originalWait,
    requests: 2,
    waits: 1,
    interrupted: null,
    line: "return response",
  },
  {
    step: stepOf("Scenario: user leaves during a request"),
    requests: 1,
    waits: 0,
    interrupted: "request",
    line: "signal?.throwIfAborted()",
  },
  {
    step: fetchOnlyWait,
    requests: 1,
    waits: 1,
    interrupted: null,
    line: "signal?.throwIfAborted()",
  },
  {
    step: correctedWait,
    requests: 1,
    waits: 1,
    interrupted: "wait",
    line: "await sleep(3000, { signal })",
  },
  {
    step: stepOf("Scenario: user leaves during a request, in Effect"),
    requests: 1,
    waits: 0,
    interrupted: "request",
    line: "return Effect.runPromise(request, { signal })",
  },
  {
    step: stepOf("Scenario: user leaves during the retry wait, in Effect"),
    requests: 1,
    waits: 1,
    interrupted: "wait",
    line: "return Effect.runPromise(request, { signal })",
  },
];

try {
  await browser("set", "viewport", "1440", "900");
  await browser("set", "media", "dark");

  for (const { step, requests, waits, interrupted, line } of runs) {
    await open(step);
    await settled();
    await check(
      `step ${step} settles with its measured outcome and confirmed conclusion`,
      `const rows = [...document.querySelectorAll(".walkthrough-line .execution-row")];
      const segments = (lane) => document.querySelectorAll('.execution-row[data-lane="' + lane + '"] .execution-track > .execution-segment');
      if (segments("request").length !== ${requests} || segments("wait").length !== ${waits}) throw new Error("wrong attempts");
      if (!rows.length || rows.some((row) => row.dataset.running !== "false")) throw new Error("rows still running");
      const interrupted = [...document.querySelectorAll('.execution-segment[data-interrupted="true"]')];
      if (interrupted.length !== ${interrupted === null ? 0 : 1}) throw new Error("wrong interrupted segment count");
      if (${JSON.stringify(interrupted)} !== null && interrupted[0]?.closest(".execution-row")?.dataset.lane !== ${JSON.stringify(interrupted)}) throw new Error("wrong interrupted lane");
      if (![...document.querySelectorAll("[role=status]")].some((node) => node.textContent.trim())) throw new Error("missing status");
      if (!document.querySelector(".walkthrough-outcome:not(.is-unexpected)")) throw new Error("conclusion hidden");
      const lit = [...document.querySelectorAll(".walkthrough-line.is-highlighted")].map((node) => node.textContent.split("\\n")[0].replace(/^\\d+/, "").trim().replace(/;$/, ""));
      if (lit.length !== 1 || lit[0] !== ${JSON.stringify(line)}) throw new Error("highlight: " + JSON.stringify(lit));
      if (!document.querySelector(".execution-marker")) throw new Error("missing caller-left marker")`,
    );
  }

  await open(originalWait);
  await browser("focus", 'button[aria-label="Type info for 503"]');
  await browser(
    "wait",
    "--fn",
    `document.querySelector("#walkthrough-type-tooltip:not([hidden])") !== null`,
  );
  await check(
    "a literal status points at the line that throws",
    `const note = document.querySelector("#walkthrough-type-tooltip").textContent;
    if (note !== "503 is not ok, so this line throws HttpError.") throw new Error(note);
    const lit = [...document.querySelectorAll(".walkthrough-line.is-highlighted")].map((node) => node.textContent);
    if (lit.length !== 1 || !lit[0].includes("throw new HttpError(response.status)")) throw new Error(JSON.stringify(lit))`,
  );
  await browser("press", "Escape");
  await browser(
    "wait",
    "--fn",
    `document.querySelector('.execution-row[data-lane="wait"][data-running="true"]') !== null`,
  );
  await check(
    "the active wait segment and the sleep line light up together",
    `const lit = [...document.querySelectorAll(".walkthrough-line.is-highlighted")].map((node) => node.textContent);
    if (lit.length !== 1 || !lit[0].includes("await sleep(3000)")) throw new Error(JSON.stringify(lit));
    const rect = document.querySelector(".walkthrough-line.is-highlighted").getBoundingClientRect();
    const pane = document.querySelector(".walkthrough-code-scroll").getBoundingClientRect();
    if (rect.top < pane.top || rect.bottom > pane.bottom) throw new Error("highlight off screen")`,
  );
  await browser("focus", ".code-walkthrough");
  await browser("press", "ArrowRight");
  await browser("wait", "800");
  await browser("press", "ArrowLeft");
  await check(
    "returning to a live step waits for Play",
    `if (!document.querySelector(".walkthrough-transport-button.is-ready")) throw new Error("started without Play")`,
  );
  await browser("press", "Space");
  await settled();
  await check(
    "leaving a live step mid-run and returning starts a clean run",
    `const segments = document.querySelectorAll(".execution-track > .execution-segment").length;
    if (segments !== 3) throw new Error("segments " + segments);
    if (new URL(location.href).searchParams.get("step") !== "${originalWait}") throw new Error(location.href)`,
  );

  await open(fetchOnlyWait);
  await browser("wait", "--fn", `document.querySelector(".execution-marker") !== null`);
  await browser("click", ".walkthrough-transport-button:not(.is-primary)");
  await check(
    "Run again disposes the active run immediately",
    `if (document.querySelector(".execution-marker")) throw new Error("stale caller-left marker");
    if (document.querySelectorAll(".execution-track > .execution-segment").length !== 0) throw new Error("stale segments");
    if (!document.querySelector('.execution-row[data-lane="request"]') || !document.querySelector('.execution-row[data-lane="wait"]')) throw new Error("rows not reserved")`,
  );
  await settled();
  await check(
    "the restarted run is unaffected by the disposed one",
    `if (!document.querySelector(".walkthrough-outcome:not(.is-unexpected)")) throw new Error("wrong outcome");
    if (document.querySelectorAll(".execution-track > .execution-segment").length !== 2) throw new Error("segments")`,
  );

  await browser("focus", ".code-walkthrough");
  await browser("press", "r");
  await check(
    "r restarts the run from the keyboard",
    `if (document.querySelector(".walkthrough-outcome")) throw new Error("did not restart")`,
  );
  await browser("press", "ArrowLeft");
  await browser("back");
  await browser(
    "wait",
    "--fn",
    `new URL(location.href).searchParams.get("step") === "${fetchOnlyWait}"`,
  );
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".walkthrough-transport-button.is-ready") !== null',
  );
  await browser("focus", ".code-walkthrough");
  await browser("press", "Space");
  await settled();
  await check(
    "back restores the live step and Play reruns it",
    `if (!document.querySelector(".walkthrough-outcome")) throw new Error("no outcome")`,
  );

  await browser("set", "viewport", "390", "844");
  await browser("set", "media", "dark", "reduced-motion");
  await open(correctedWait);
  await settled();
  await check(
    "portrait keeps code, trace and stepper on screen with reduced motion",
    `if (document.documentElement.scrollWidth > innerWidth) throw new Error("horizontal overflow");
    const controls = document.querySelector(".walkthrough-controls").getBoundingClientRect();
    if (controls.bottom > innerHeight + 1) throw new Error("controls off screen");
    const rows = [...document.querySelectorAll(".walkthrough-line .execution-row")];
    if (!rows.length || rows.some((row) => row.getBoundingClientRect().width <= 0)) throw new Error("inline rows missing");
    if (getComputedStyle(document.querySelector(".execution-segment")).transitionDuration !== "0s") throw new Error("segment transition kept");
    const again = document.querySelector(".walkthrough-transport-button:not(.is-primary)").getBoundingClientRect();
    if (again.height > 40) throw new Error("run again button wraps")`,
  );
  await browser("set", "media", "light");
  await check(
    "light scheme uses the blog theme",
    `if (getComputedStyle(document.documentElement).getPropertyValue("--theme-bg").trim() !== "#f2cc8f") throw new Error("light theme missing")`,
  );

  await browser("set", "viewport", "1440", "900");
  await browser("set", "media", "dark");
  await open(1);
  await check(
    "the focused presentation surface draws no outline",
    `const active = document.activeElement;
    if (!active.classList.contains("code-walkthrough")) throw new Error("focus is on " + active.className);
    if (getComputedStyle(active).outlineStyle !== "none") throw new Error("outline " + getComputedStyle(active).outline)`,
  );
  let reachedNext = false;
  for (let press = 0; press < 8 && !reachedNext; press++) {
    await browser("press", "Tab");
    reachedNext = (
      await browser("eval", `document.activeElement.getAttribute("aria-label") === "Next step"`)
    ).includes("true");
  }
  if (!reachedNext) {
    throw new Error("Tab never reached Next step");
  }
  await check(
    "keyboard focus on a control still shows a ring",
    `const active = document.activeElement;
    if (!active.matches(":focus-visible") || getComputedStyle(active).outlineStyle === "none") throw new Error("no focus ring on " + active.getAttribute("aria-label"))`,
  );
  await browser("press", "Enter");
  await browser("wait", "--fn", `new URL(location.href).searchParams.get("step") === "2"`);
  await check(
    "Enter on Next step goes straight from the opening to the retry loop",
    `const title = document.querySelector(".walkthrough-step h3, .walkthrough-step h2").textContent;
    if (title !== "Start from a stripped-back Day 1") throw new Error("step 2 is " + title)`,
  );

  await firstPaint();

  for (const [title, operation] of [
    ["Example: user cancels a big import", "yield* saveTracks(validated)"],
    ["Example: user leaves while a batch loads", "concurrency: 2"],
    ["Example: user closes a live dashboard", 'Schedule.spaced("3 seconds")'],
  ]) {
    if (!title || !operation) {
      throw new Error("Missing composition example");
    }
    await open(stepOf(title));
    await check(
      `${title} shows its operation and cancellation boundary`,
      `const code = document.querySelector(".walkthrough-code-pane").textContent;
      if (!code.includes(${JSON.stringify(operation)})) throw new Error("missing example");
      if (!code.includes("Effect.runPromise(program, { signal })")) throw new Error("missing signal boundary")`,
    );
    if (title === "Example: user leaves while a batch loads") {
      await browser(
        "wait",
        "--timeout",
        "15000",
        "--fn",
        `document.querySelector(".walkthrough-run.is-settled") !== null`,
      );
      await check(
        "batch still interrupts the two active requests and never starts the third",
        `if (document.querySelectorAll(".walkthrough-run-segment.is-interrupted").length !== 2) throw new Error("batch interruptions");
        if (!document.querySelector(".walkthrough-trace-never")) throw new Error("queued request started")`,
      );
      continue;
    }
    await browser(
      "wait",
      "--timeout",
      "15000",
      "--fn",
      `document.querySelector(".execution-marker") !== null && document.querySelector('.execution-segment[data-interrupted="true"]') !== null && document.querySelector('.execution-row[data-running="true"]') === null`,
    );
    if (title === "Example: user cancels a big import") {
      await check(
        "import completes read, interrupts validation and never starts save",
        `const segments = (lane) => document.querySelectorAll('.walkthrough-line .execution-row[data-lane="' + lane + '"] .execution-track > .execution-segment');
        if (segments("readExport").length !== 1 || segments("readExport")[0].dataset.interrupted !== "false") throw new Error("read");
        if (segments("validateTracks").length !== 1 || segments("validateTracks")[0].dataset.interrupted !== "true") throw new Error("validation");
        if (!document.querySelector('.execution-row[data-lane="saveTracks"]') || segments("saveTracks").length !== 0) throw new Error("save");
        if (![...document.querySelectorAll("[role=status]")].some((node) => node.textContent.trim())) throw new Error("missing status")`,
      );
    } else {
      await check(
        "dashboard stops the refresh wait after two completed requests",
        `const segments = (lane) => document.querySelectorAll('.walkthrough-line .execution-row[data-lane="' + lane + '"] .execution-track > .execution-segment');
        if (segments("products").length !== 2 || [...segments("products")].some((node) => node.dataset.interrupted !== "false")) throw new Error("requests");
        if (segments("products:wait").length !== 2 || segments("products:wait")[1].dataset.interrupted !== "true") throw new Error("refresh wait");
        if (![...document.querySelectorAll("[role=status]")].some((node) => node.textContent.trim())) throw new Error("missing status")`,
      );
    }
  }

  await browser("open", `${origin}/effect-pilled-day-1-typed-errors/?step=4`);
  await browser("wait", "--fn", `document.querySelector(".code-walkthrough") !== null`);
  await check(
    "Day 1 is unchanged: no live run, same code pane",
    `if (document.querySelector(".walkthrough-run, .walkthrough-transport-button:not(:disabled)")) throw new Error("run UI leaked into Day 1");
    if (document.querySelector(".walkthrough-filename").textContent !== "plain/fetch-with-retry.ts") throw new Error("wrong file")`,
  );
  const lab = await browser(
    "eval",
    `fetch("/labs/day-2-cancellation/").then((response) => response.status)`,
  );
  if (!lab.includes("404")) {
    throw new Error(`Retired lab route returned ${lab}`);
  }
  console.log("✓ the retired lab route is gone");
} catch (error) {
  console.error(
    await browser(
      "eval",
      `JSON.stringify({
    url: location.href,
    status: [...document.querySelectorAll("[role=status]")].map((node) => node.textContent),
    lit: [...document.querySelectorAll(".walkthrough-line.is-highlighted")].map((node) => node.textContent),
  })`,
    ).catch(() => "no page state"),
  );
  throw error;
} finally {
  await browser("close");
}
