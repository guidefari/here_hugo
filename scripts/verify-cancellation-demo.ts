const url = process.argv[2] ?? "https://hugo.localhost/labs/day-2-cancellation/";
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

try {
  await browser("open", url);
  await browser("wait", "--fn", `customElements.get("cancellation-demo") !== undefined`);
  await browser("snapshot", "-i");
  for (const variant of ["original", "fetch-only", "typescript", "effect"]) {
    for (const phase of ["fetch", "backoff"]) {
      console.log(`Checking ${variant}: cancel during ${phase}`);
      await browser("click", `[data-variant="${variant}"]`);
      await browser("click", `[data-action="${phase}"]`);
      await browser("wait", "--fn", `document.querySelector(".active-line") !== null`);
      await browser(
        "wait",
        "--fn",
        `document.querySelector('[data-action="run"]').disabled === false`,
      );
      await browser(
        "eval",
        `(() => {
        const log = document.querySelector("[data-events]").textContent;
        const expected = ${JSON.stringify(variant === "original" ? "Request completed after the caller left" : "Operation settled after cancellation")};
        if (!log.includes(expected)) throw new Error("Wrong outcome: " + log);
        if (!log.includes("Caller left")) throw new Error("Preset did not leave the screen");
        const attempts = document.querySelector("[data-attempts]").textContent;
        if (attempts !== ${JSON.stringify(variant === "original" ? "2 attempts" : "1 attempt")}) throw new Error(attempts);
        const source = document.querySelector("[data-source]:not([hidden])");
        if (source.dataset.source !== ${JSON.stringify(variant)}) throw new Error("Wrong source displayed");
        if (!source.querySelector(".active-line")) throw new Error("Missing execution highlight");
        return "passed";
      })()`,
      );
      console.log(`✓ ${variant}: cancel during ${phase}`);
    }
  }
  await browser("click", '[data-variant="original"]');
  await browser("click", '[data-action="backoff"]');
  await browser("click", '[data-action="reset"]');
  await browser("click", '[data-variant="effect"]');
  await browser("click", '[data-action="fetch"]');
  await browser("wait", "--fn", `document.querySelector('[data-action="run"]').disabled === false`);
  await browser(
    "eval",
    `(() => {
    const log = document.querySelector("[data-events]").textContent;
    if (log.includes("HTTP 503") || log.includes("Attempt 2")) throw new Error("Stale run leaked after reset");
    if (!log.includes("Operation settled after cancellation")) throw new Error(log);
    return "reset passed";
  })()`,
  );
  console.log("✓ reset and implementation switching isolate runs");
  await browser("click", '[data-action="run"]');
  await browser("focus", '[data-action="leave"]');
  await browser("press", "Enter");
  await browser("wait", "--fn", `document.querySelector('[data-action="run"]').disabled === false`);
  await browser(
    "eval",
    `(() => {
    if (!document.querySelector(".screen-left")) throw new Error("Keyboard did not leave the screen");
    if (!document.querySelector("[data-events]").textContent.includes("Operation settled after cancellation")) throw new Error("Keyboard cancellation did not settle");
    return "keyboard passed";
  })()`,
  );
  console.log("✓ keyboard cancellation");
  await browser("set", "viewport", "390", "844");
  await browser("set", "media", "dark", "reduced-motion");
  await browser("click", '[data-action="fetch"]');
  await browser("wait", "--fn", `document.querySelector('[data-action="run"]').disabled === false`);
  await browser(
    "eval",
    `(() => {
    if (document.documentElement.scrollWidth > innerWidth) throw new Error("Mobile page overflows horizontally");
    if (getComputedStyle(document.querySelector(".source-panel")).position !== "sticky") throw new Error("Mobile source is not kept visible");
    if (getComputedStyle(document.querySelector(".activity-light")).animationName !== "none") throw new Error("Reduced motion was ignored");
    if (getComputedStyle(document.documentElement).getPropertyValue("--theme-bg").trim() !== "#1a2f38") throw new Error("Blog dark theme was not applied");
    return "mobile passed";
  })()`,
  );
  await browser("set", "media", "light");
  await browser(
    "eval",
    `(() => {
    if (getComputedStyle(document.documentElement).getPropertyValue("--theme-bg").trim() !== "#f2cc8f") throw new Error("Blog light theme was not applied");
    return "light mode passed";
  })()`,
  );
  console.log("✓ mobile layout, reduced motion, and light/dark schemes");
} catch (error) {
  console.error(
    await browser(
      "eval",
      `JSON.stringify({
    status: document.querySelector("[data-status]")?.textContent,
    active: document.querySelectorAll(".active-line").length,
    log: document.querySelector("[data-events]")?.textContent,
    source: document.querySelector("[data-source]:not([hidden])")?.dataset.source
  })`,
    ),
  );
  throw error;
} finally {
  await browser("close");
}
