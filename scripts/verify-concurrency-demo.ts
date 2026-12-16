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

async function step(title: string, technology?: "typescript" | "effect") {
  const index = Number(
    await browser(
      "eval",
      `JSON.parse(document.querySelector("code-walkthrough-player").dataset.walkthrough).frames.findIndex(frame => frame.title === ${JSON.stringify(title)} && (${JSON.stringify(technology ?? null)} === null || frame.technology === ${JSON.stringify(technology ?? null)})) + 1`,
    ),
  );
  if (!Number.isInteger(index) || index < 1) {
    throw new Error(`Missing step: ${title}`);
  }
  await browser("open", `${url}?step=${index}`);
  await browser("wait", "--fn", 'document.querySelector(".code-walkthrough") !== null');
  await browser(
    "eval",
    'document.querySelector(".walkthrough-transport-button.is-ready")?.click()',
  );
}

async function settled() {
  await browser(
    "wait",
    "--timeout",
    "30000",
    "--fn",
    'document.querySelector(".pool-experience") && document.querySelector(".pool-experience").dataset.outcome !== "running" && !document.querySelector(".pool-product.is-stopping")',
  );
  await check(
    "the timeline ends at the measured duration",
    `const end = document.querySelector(".pool-axis span:last-child").textContent;
    if (!document.querySelector(".pool-history-name").textContent.endsWith(end)) throw new Error("Wrong axis end: " + end);
    const marker = document.querySelector(".pool-returned");
    if (marker.style.left !== "100%") throw new Error("Return marker at " + marker.style.left);`,
  );
}

async function checkResult(saved: string, failed: string, remaining: string) {
  const groups = [`Saved: ${saved}`, `Failed: ${failed}`, `Remaining: ${remaining}`];
  await check(
    groups.join(" · "),
    `const actual = [...document.querySelectorAll(".pool-result > span")].map(node => node.textContent);
    if (JSON.stringify(actual) !== JSON.stringify(${JSON.stringify(groups)})) throw new Error("Unexpected batch result: " + actual.join(" / "));`,
  );
}

try {
  await browser("set", "viewport", "1440", "900");
  await browser("open", url);
  await browser("wait", "--fn", 'document.querySelector(".code-walkthrough") !== null');
  await step("Build a worker pool");
  await check(
    "connects the worker pool explanation to the relevant code",
    `const hovers = [...document.querySelectorAll(".walkthrough-prose-hover")].map(node => node.textContent);
    for (const phrase of ["three workers", "concurrency limit", "takes the next ID"]) {
      if (!hovers.includes(phrase)) throw new Error("Missing code reference: " + phrase);
    }`,
  );

  for (const title of ["Build a worker pool", "Let Effect manage the workers"]) {
    await step(title);
    const limit = 3;
    await check(
      `${title}: identifies the implementation with its icon`,
      `const icon = document.querySelector(".walkthrough-heading-icon");
      if (icon?.getAttribute("alt") !== ${JSON.stringify(title === "Build a worker pool" ? "TypeScript" : "Effect")}) throw new Error("Missing implementation icon");`,
    );
    if (title === "Let Effect manage the workers") {
      await check(
        "forEach links directly to its API documentation",
        `const link = document.querySelector('.walkthrough-explanation a[href="https://effect.website/docs/v4/api/effect/Effect/#forEach"]');
        if (!link || link.target !== "_blank" || !link.rel.includes("noopener")) throw new Error("Missing inline documentation link");`,
      );
    }
    await browser(
      "wait",
      "--fn",
      `document.querySelector(".pool-experience")?.dataset.active === "${limit}"`,
    );
    await browser("eval", 'document.querySelector(".code-walkthrough").focus()');
    await browser("press", "Space");
    await browser(
      "wait",
      "--fn",
      'document.querySelector(".walkthrough-transport-button.is-primary")?.getAttribute("aria-pressed") === "true"',
    );
    await check(
      `${title}: Space pauses without completing active requests`,
      `if (document.querySelectorAll(".pool-product.is-fetch").length !== ${limit}) throw new Error("Pause discarded active requests");`,
    );
    await browser("press", "Space");
    await browser(
      "wait",
      "--fn",
      'document.querySelector(".walkthrough-transport-button.is-primary")?.getAttribute("aria-pressed") === "false"',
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
      const fetches = [...document.querySelectorAll(".pool-segment.is-fetch")].map(node => node.getBoundingClientRect());
      if (fetches[1].width >= fetches[0].width || fetches[0].width >= fetches[2].width) throw new Error("Fetch lengths should vary by product");
      const firstSave = document.querySelector(".pool-segment.is-save").getBoundingClientRect();
      if (fetches[3].left >= firstSave.right) throw new Error("Product 4 waited for product 1");
      window.poolObserver.disconnect();`,
    );
    await browser(
      "screenshot",
      title === "Build a worker pool"
        ? "/tmp/day03-scenario-typescript.png"
        : "/tmp/day03-scenario-effect.png",
    );
  }

  for (const technology of ["typescript", "effect"] as const) {
    await step("Let running imports finish", technology);
    await settled();
    await checkResult("#1, #2, #3, #4, #5, #6", "None", "#7, #8");
    await check(
      `${technology}: cancellation lets the three running imports finish`,
      `for (const [selector, expected] of [
      [".pool-product.is-saved", 6],
      [".pool-product.is-interrupted", 0],
      [".pool-never", 2],
      [".pool-cancelled", 8],
    ]) {
      if (document.querySelectorAll(selector).length !== expected) throw new Error(selector);
    }
    if (document.querySelector(".pool-experience").dataset.outcome !== "cancelled") throw new Error("Wrong outcome");
    if (!document.querySelector(".pool-experience").textContent.includes("3 imports finished by")) throw new Error("Missing finish-current summary");`,
    );
  }

  await check(
    "cancellation comparisons use separate slides, not hidden tabs",
    `if (document.querySelector(".walkthrough-variant-tab")) throw new Error("Cancellation tabs still present");`,
  );
  await step("Cancel running imports", "typescript");
  await settled();
  await check(
    "Cancel running imports: the wired TypeScript pool cancels like Effect",
    `for (const [selector, expected] of [
      [".pool-product.is-saved", 3],
      [".pool-product.is-interrupted", 3],
      [".pool-never", 2],
    ]) {
      if (document.querySelectorAll(selector).length !== expected) throw new Error(selector);
    }
    if (!document.querySelector(".pool-experience").textContent.includes("after every import stopped")) throw new Error("Returned before cleanup finished");
    const notes = document.querySelector(".walkthrough-step").textContent;
    if (!notes.includes("interrupt a fetch or a save")) throw new Error("Stale cancellation explanation");
    const runLink = document.querySelector('a[href*="/play/?snapshot="]');
    if (!runLink || new URL(runLink.href).searchParams.get("snapshot") !== "day-03/06-pool-cancel") throw new Error("Wrong cancellation snapshot");
    if (!document.querySelector(".walkthrough-code-pane").textContent.includes("AbortSignal.any")) throw new Error("Code pane did not switch");`,
  );

  for (const implementation of ["Effect"]) {
    await step("Cancel running imports", "effect");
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
      `${implementation}: never-started products point to admission or the parent task`,
      `const lines = [...document.querySelectorAll(".walkthrough-line.is-highlighted")].map(node => node.textContent);
       if (!lines.some(line => /remaining.next|concurrency:|Effect.forEach/.test(line))) throw new Error(JSON.stringify(lines));
      if (lines.some(line => /await importOne|try: \\(signal\\)/.test(line))) throw new Error("Highlighted an operation that never ran");`,
    );
    await browser("hover", ".pool-segment.is-fetch.is-interrupted");
    await check(
      `${implementation}: interrupted fetch history points back to the running call`,
      `const text = [...document.querySelectorAll(".walkthrough-line.is-highlighted")].map(node => node.textContent).join("\\n");
       if (!/importOne|importProduct/.test(text)) throw new Error(text);`,
    );
    if (implementation === "Effect") {
      await browser("screenshot", "/tmp/day03-parent-cancellation.png");
    }
  }

  for (const technology of ["typescript", "effect"] as const) {
    await step("Close the session, even when cancelled", technology);
    await browser(
      "wait",
      "--fn",
      'document.querySelector(".walkthrough-line.is-highlighted .execution-row[data-lane=import][data-running=true]") !== null',
    );
    await browser(
      "wait",
      "--fn",
      'document.querySelector(".walkthrough-line.is-highlighted .execution-row[data-lane=close][data-running=true]") !== null',
    );
    await check(
      `${technology}: the caller waits during cleanup`,
      `const [work, close] = document.querySelectorAll(".walkthrough-code .execution-row");
       if (!work.parentElement.textContent.includes("importProduct") || !work.textContent.includes("Import cancelled")) throw new Error("Missing cancellation at importProduct");
       if (!close.parentElement.textContent.includes("closeSession") || !close.textContent.includes("caller waits")) throw new Error("Missing wait at closeSession");`,
    );
    await browser(
      "wait",
      "--fn",
      'document.querySelector(".execution-row[data-lane=close]")?.textContent.includes("caller gets the error")',
    );
    await check(
      `${technology}: import stops at cancellation and returns after closing the session`,
      `const times = [...document.querySelectorAll(".execution-row")].map(node => parseFloat(node.textContent));
    if (!(times[0] >= 1.2 && times[1] >= times[0] + 0.9)) throw new Error("Unexpected cleanup timestamps: " + times);
    const [work, close] = [...document.querySelectorAll(".execution-segment")].map(el => el.getBoundingClientRect());
    if (!work.width || !close.width || Math.abs(work.right - close.left) > 1) throw new Error("Cleanup must start where the import stopped");
    if (document.querySelector(".pool-experience")) throw new Error("Cleanup should not be a pool delay");`,
    );
  }

  for (const technology of ["typescript", "effect"] as const) {
    await step("Keep importing after a failure", technology);
    await settled();
    await checkResult("#1, #2, #3, #4, #6, #7, #8", "#5", "None");
    await check(
      `${technology}: one failure leaves the other workers importing the whole batch`,
      `if (document.querySelector(".pool-experience").dataset.outcome !== "failed") throw new Error("Wrong outcome");
    if (document.querySelectorAll(".pool-product.is-failed").length !== 1) throw new Error("Missing failure");
    if (document.querySelectorAll(".pool-product.is-interrupted").length !== 0) throw new Error("Something stopped");
    if (document.querySelectorAll(".pool-product.is-saved").length !== 7) throw new Error("Rest of batch not imported");
    if (!document.querySelector(".pool-experience").textContent.includes("saved 4 more in between")) throw new Error("Missing summary");`,
    );
  }

  await step("Stop the other workers", "typescript");
  await settled();
  await checkResult("#1, #2, #3", "#5", "#4, #6, #7, #8");
  await check(
    "Stop other workers: the wired TypeScript pool stops its siblings like Effect",
    `if (document.querySelector(".pool-experience").dataset.outcome !== "failed") throw new Error("Wrong outcome");
    const link = document.querySelector('a[href*="/play/?snapshot="]');
    if (!link || new URL(link.href).searchParams.get("snapshot") !== "day-03/09-pool-failure") throw new Error("The slide must open the failure example");
    if (new URL(link.href).searchParams.get("from") !== new URL(location.href).searchParams.get("step")) throw new Error("Wrong return step");
    if (document.querySelector(".walkthrough-variant-tab")) throw new Error("Failure tabs still present");
    if (!document.querySelector(".walkthrough-step").textContent.includes("this pool stops the other workers")) throw new Error("Stale failure explanation");
    if (document.querySelectorAll(".pool-product.is-interrupted").length !== 2) throw new Error("Siblings not stopped");
    if (document.querySelectorAll(".pool-product.is-saved").length !== 3) throw new Error("Wrong saves");`,
  );

  await step("Stop the other workers", "effect");
  await settled();
  await checkResult("#1, #2, #3", "#5", "#4, #6, #7, #8");
  await check(
    "Effect: reports failure only after the other imports stop",
    `if (document.querySelector(".pool-experience").dataset.outcome !== "failed") throw new Error("Wrong outcome");
      if (document.querySelectorAll(".pool-product.is-failed").length !== 1) throw new Error("Missing failure");
      if (document.querySelectorAll(".pool-product.is-interrupted").length !== 2) throw new Error("Wrong interrupted products");
      if (!document.querySelector(".pool-experience").textContent.includes("after every import stopped")) throw new Error("Returned before cleanup finished");`,
  );
  await step("Build a worker pool");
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
    if (document.querySelector(".pool-limits [aria-pressed=true]")?.textContent !== "1") throw new Error("Wrong displayed limit");`,
  );
  await browser("click", '[aria-label="4 work slots"]');
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".pool-experience")?.dataset.active === "4"',
  );
  await browser("click", ".walkthrough-transport-button.is-stop");
  await settled();
  await check(
    "manual cancellation disposes the selected run without saving waiting products",
    `if (document.querySelectorAll(".pool-product.is-interrupted").length !== 4) throw new Error("Wrong interruption count");
    if (document.querySelector(".pool-experience").dataset.saved !== "0") throw new Error("Unexpected save");`,
  );
  await browser("click", '.pool-controls [aria-label="Reset import"]');
  await check(
    "reset clears the timeline and waits for Play beside Concurrency",
    `if (!document.querySelector(".pool-controls .is-ready")) throw new Error("Missing Play");
    if (document.querySelector(".walkthrough-stepper .walkthrough-transport")) throw new Error("Duplicate controls");
    if (document.querySelector(".pool-segment, .pool-result, .pool-controls + .walkthrough-run-status")) throw new Error("Stale run");`,
  );
  await browser("click", ".pool-controls .is-ready");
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
  await browser("click", ".walkthrough-transport-button.is-stop");
  await settled();

  await step("Let Effect manage the workers");
  await browser("click", '[aria-label="2 work slots"]');
  await browser(
    "wait",
    "--fn",
    'document.querySelector(".pool-experience")?.dataset.active === "2"',
  );
  await check(
    "the Effect limit control updates the native option shown in the code",
    `const code = [...document.querySelectorAll(".walkthrough-line")].map(node => node.textContent).join("\\n");
    if (!code.includes("concurrency: 2,")) throw new Error(code);`,
  );
  await browser("click", ".walkthrough-transport-button.is-stop");
  await settled();

  await browser("set", "viewport", "390", "844");
  await browser("set", "media", "light", "reduced-motion");
  await step("Let Effect manage the workers");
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
  await browser("click", ".walkthrough-transport-button.is-stop");
  await settled();
  await browser("screenshot", "/tmp/day03-scenario-mobile.png");
  await step("The part I’d rather not write twice");
  await check(
    "the conclusion explains code ownership rather than replaying the execution",
    `const text = document.body.innerText;
    for (const phrase of ["worker pool", "Effect.uninterruptible", "Effect.forEach"]) {
      if (!text.includes(phrase)) throw new Error("Missing conclusion: " + phrase);
    }
    if (document.querySelector(".pool-experience")) throw new Error("The conclusion should not replay a scenario");`,
  );
  await browser("screenshot", "/tmp/day03-conclusion-mobile.png");
  const errors = await browser("errors");
  if (errors.trim()) {
    throw new Error(errors);
  }
  console.log("Concurrency browser checks passed.");
} finally {
  await browser("close");
}
