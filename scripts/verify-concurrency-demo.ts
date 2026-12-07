const origin = process.argv[2] ?? "https://hugo.localhost";
const url = `${origin}/effect-pilled-day-3-bounded-concurrency/`;
const session = `concurrency-check-${process.pid}`;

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
  await browser("eval", `(() => { ${script}; return true; })()`);
  console.log(`✓ ${name}`);
}

async function step(title: string) {
  const index = Number(
    await browser(
      "eval",
      `JSON.parse(document.querySelector("code-walkthrough-player").dataset.walkthrough).frames.findIndex(frame => frame.title === ${JSON.stringify(title)}) + 1`,
    ),
  );
  if (!Number.isInteger(index) || index < 1) {
    throw new Error(`Missing step: ${title}`);
  }
  await browser("open", `${url}?step=${index}`);
  await browser("wait", "--fn", 'document.querySelector(".code-walkthrough") !== null');
  await browser("eval", 'document.querySelector(".walkthrough-run-again.is-play")?.click()');
}

async function settled() {
  await browser(
    "wait",
    "--timeout",
    "30000",
    "--fn",
    'document.querySelector(".pool-experience") && document.querySelector(".pool-experience").dataset.outcome !== "running" && !document.querySelector(".pool-product.is-stopping")',
  );
}

try {
  await browser("set", "viewport", "1440", "900");
  await browser("open", url);
  await browser("wait", "--fn", 'document.querySelector(".code-walkthrough") !== null');
  await step("Process up to three products at a time");
  await check(
    "explains async workers, waiting and concurrency limits before the pool code",
    `const text = document.body.innerText;
    for (const phrase of ["Start three async functions", "While one request waits for a response, another can start.", "JavaScript still runs one piece of code at a time"]) {
      if (!text.includes(phrase)) throw new Error("Missing explanation: " + phrase);
    }`,
  );

  for (const title of [
    "Start every import at once with Promise.all",
    "Fetch and save up to three products at a time",
    "Give forEach a concurrency limit",
  ]) {
    await step(title);
    const limit = title.includes("Promise.all") ? 8 : 3;
    await browser(
      "wait",
      "--fn",
      `document.querySelector(".pool-experience")?.dataset.active === "${limit}"`,
    );
    await check(
      `${title}: the board shows the real initial concurrency`,
      `if (document.querySelectorAll(".pool-product.is-fetch").length !== ${limit}) throw new Error("Wrong active cards");
      window.poolPeak = ${limit};
      window.poolObserver?.disconnect();
      window.poolObserver = new MutationObserver(() => {
        window.poolPeak = Math.max(window.poolPeak, Number(document.querySelector(".pool-experience")?.dataset.active ?? 0));
      });
      window.poolObserver.observe(document.querySelector(".pool-experience"), { attributes: true, subtree: true });`,
    );
    await settled();
    await check(
      `${title}: all eight save once without exceeding the limit`,
      `if (window.poolPeak !== ${limit}) throw new Error("Wrong peak " + window.poolPeak);
      if (document.querySelectorAll(".pool-product.is-saved").length !== 8) throw new Error("Missing saves");
      if (document.querySelectorAll(".pool-segment.is-save.is-done").length !== 8) throw new Error("Wrong save history");
      window.poolObserver.disconnect();`,
    );
  }

  for (const implementation of ["TypeScript", "Effect"]) {
    await step(
      implementation === "Effect"
        ? "Scenario: user cancels the Effect import"
        : "Scenario: user cancels while products 4–6 fetch",
    );
    await settled();
    await check(
      `${implementation}: auto-cancel preserves 3 saves, interrupts 3, never starts 2`,
      `for (const [selector, expected] of [
        [".pool-product.is-saved", 3],
        [".pool-product.is-interrupted", 3],
        [".pool-product.is-waiting", 2],
        [".pool-never", 2],
      ]) {
        if (document.querySelectorAll(selector).length !== expected) throw new Error(selector);
      }
      if (document.querySelector(".pool-experience").dataset.outcome !== "cancelled") throw new Error("Wrong outcome");
      if (!document.querySelector(".pool-experience").textContent.includes("after every import stopped")) throw new Error("Returned before cleanup finished");`,
    );
    await browser("hover", ".pool-never");
    await check(
      `${implementation}: never-started products highlight admission, not the operation`,
      `const lines = [...document.querySelectorAll(".walkthrough-line.is-highlighted")].map(node => node.textContent);
      if (!lines.some(line => /remaining.next|concurrency:/.test(line))) throw new Error(JSON.stringify(lines));
      if (lines.some(line => /await importOne|try: \\(signal\\)/.test(line))) throw new Error("Highlighted an operation that never ran");`,
    );
    await browser("hover", ".pool-segment.is-fetch.is-interrupted");
    await check(
      `${implementation}: interrupted fetch history points back to the running call`,
      `const text = [...document.querySelectorAll(".walkthrough-line.is-highlighted")].map(node => node.textContent).join("\\n");
      if (!/importOne/.test(text)) throw new Error(text);`,
    );
  }

  for (const title of [
    "Scenario: product 5's fetch fails",
    "Scenario: product 5's fetch fails, and forEach stops the rest",
  ]) {
    await step(title);
    await settled();
    await check(
      `${title}: reports failure only after the other imports stop`,
      `if (document.querySelector(".pool-experience").dataset.outcome !== "failed") throw new Error("Wrong outcome");
      if (document.querySelectorAll(".pool-product.is-failed").length !== 1) throw new Error("Missing failure");
      if (document.querySelectorAll(".pool-product.is-interrupted").length !== 2) throw new Error("Wrong interrupted products");
      if (!document.querySelector(".pool-experience").textContent.includes("after every import stopped")) throw new Error("Returned before cleanup finished");`,
    );
  }

  await step("Fetch and save up to three products at a time");
  await browser("click", '[aria-label="1 work slots"]');
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".pool-experience")?.dataset.active === "1"',
  );
  await check(
    "one-slot selection updates the code and restarts with one worker",
    `if (document.querySelectorAll(".pool-product.is-fetch").length !== 1) throw new Error("Wrong worker count");
    if (document.querySelector('[aria-label="1 work slots"]').getAttribute("aria-pressed") !== "true") throw new Error("Wrong selection");
    if (!document.querySelector(".pool-controls").textContent.includes("concurrency: 1")) throw new Error("Wrong displayed limit");`,
  );
  await browser("click", '[aria-label="4 work slots"]');
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".pool-experience")?.dataset.active === "4"',
  );
  await browser("click", ".pool-cancel");
  await settled();
  await check(
    "manual cancellation disposes the selected run without saving waiting products",
    `if (document.querySelectorAll(".pool-product.is-interrupted").length !== 4) throw new Error("Wrong interruption count");
    if (document.querySelector(".pool-experience").dataset.saved !== "0") throw new Error("Unexpected save");`,
  );
  await browser("click", ".walkthrough-run-again");
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".pool-experience")?.dataset.active === "4"',
  );
  await check(
    "replay retains the chosen limit but clears old history",
    `if (document.querySelectorAll(".pool-product.is-interrupted").length !== 0) throw new Error("Stale cancelled products");
    if (document.querySelectorAll(".pool-segment").length !== 4) throw new Error("Stale segments");`,
  );
  await browser("click", ".pool-cancel");
  await settled();

  await browser("set", "viewport", "390", "844");
  await browser("set", "media", "light", "reduced-motion");
  await step("Give forEach a concurrency limit");
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".pool-experience")?.dataset.active === "3"',
  );
  await check(
    "portrait keeps the board, code and stepper inside the viewport",
    `for (const selector of [".pool-board", ".walkthrough-code-scroll", ".walkthrough-controls"]) {
      const rect = document.querySelector(selector).getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20 || rect.left < 0 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1) {
        throw new Error(selector + " " + JSON.stringify(rect.toJSON()));
      }
    }
    if (getComputedStyle(document.querySelector(".pool-product")).transitionDuration !== "0s") throw new Error("Motion not reduced");`,
  );
  await browser("click", ".pool-cancel");
  await settled();
  const errors = await browser("errors");
  if (errors.trim()) {
    throw new Error(errors);
  }
  console.log("Concurrency browser checks passed.");
} finally {
  await browser("close");
}
