const blog = process.argv[2] ?? "https://hugo.localhost";
const research = process.argv[3] ?? "https://research.localhost";
const session = `document-styles-${process.pid}`;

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

const elementCheck = `
  document.querySelector("[data-style-fixture]")?.remove();
  const fixture = document.createElement("section");
  fixture.dataset.styleFixture = "";
  fixture.innerHTML = '<h2>Heading</h2><p>Paragraph <a href="https://example.invalid/style-audit">Link</a> <strong>strong</strong> <em>emphasis</em> <code>code</code></p><ul><li>Bullet</li></ul><ol><li>Number</li></ol><table><tr><th>Heading</th><td>Cell</td></tr></table><button>Control</button><input aria-label="Style audit input">';
  (document.querySelector(".cover-room") ?? document.querySelector("main"))?.append(fixture);
  const style = selector => {
    const element = fixture.querySelector(selector);
    if (!element) throw new Error("Missing fixture " + selector);
    return getComputedStyle(element);
  };
  if (!style("a").textDecorationLine.includes("underline")) throw new Error("Plain links need underlines");
  const colour = document.createElement("span");
  colour.style.color = "var(--theme-highlight, var(--theme-cyan, currentColor))";
  fixture.append(colour);
  if (style("a").color !== getComputedStyle(colour).color) throw new Error("Plain links need theme colour");
  if (parseFloat(style("h2").fontSize) <= parseFloat(style("p").fontSize)) throw new Error("Heading hierarchy was reset");
  if (parseInt(style("strong").fontWeight) <= parseInt(style("p").fontWeight)) throw new Error("Strong emphasis was reset");
  if (style("em").fontStyle !== "italic") throw new Error("Italic emphasis was reset");
  if (style("ul").listStyleType !== "disc" || style("ol").listStyleType !== "decimal") throw new Error("List markers were reset");
  if (parseFloat(style("ul").paddingInlineStart) === 0) throw new Error("Lists need room for markers");
  if (style("th").borderBottomStyle !== "solid" || parseFloat(style("td").paddingInlineStart) === 0) throw new Error("Tables lost their header rule or cell spacing");
  if (style("button").fontFamily !== style("p").fontFamily || style("input").fontFamily !== style("p").fontFamily) throw new Error("Controls lost the document font");
`;

try {
  await browser("set", "viewport", "1440", "900");
  for (const scheme of ["light", "dark"]) {
    await browser("set", "media", scheme);
    for (const [name, url] of [
      ["blog article", `${blog}/bounded-concurrency-first/`],
      ["walkthrough", `${blog}/effect-pilled-day-3-bounded-concurrency/`],
      ["research library", `${research}/`],
      ["research reader", `${research}/reports/elm-architecture/`],
      ["interactive foundations", `${research}/foundations/`],
      ["wheel atlas", `${research}/wheels/`],
      ["cover moodboard", `${research}/moodboard/`],
      ["GPU experiments", `${research}/gpu/`],
    ]) {
      await browser("open", url);
      await browser("wait", "--fn", 'document.querySelector("main") !== null');
      if (name === "walkthrough") {
        await browser("wait", "--fn", 'document.querySelector(".code-walkthrough") !== null');
      }
      await check(`${name}: basic elements work without prose classes (${scheme})`, elementCheck);
      await browser("press", "Tab");
      await browser("focus", "[data-style-fixture] a");
      await check(
        `${name}: keyboard focus stays visible (${scheme})`,
        `
        const link = document.querySelector("[data-style-fixture] a");
        const style = getComputedStyle(link);
        if (!link.matches(":focus-visible") || style.outlineStyle === "none" || parseFloat(style.outlineWidth) < 2) throw new Error("Missing keyboard focus");
      `,
      );
      await browser("eval", 'document.querySelector("[data-style-fixture]").remove()');
      if (name === "wheel atlas" || name === "cover moodboard") {
        const control = name === "wheel atlas" ? "a.atlas-button" : ".dock-arrow";
        await check(
          `${name}: navigation keeps its explicit style (${scheme})`,
          `
          const control = document.querySelector(${JSON.stringify(control)});
          if (!control || getComputedStyle(control).textDecorationLine.includes("underline")) throw new Error("Navigation override was lost");
        `,
        );
      }
      if (name === "blog article") {
        await check(
          `real article links stay visibly linked (${scheme})`,
          `
          const links = [...document.querySelectorAll("article p a[href]")];
          if (links.length === 0) throw new Error("No article links to check");
          for (const link of links) {
            if (!getComputedStyle(link).textDecorationLine.includes("underline")) throw new Error("Article link lost its underline: " + link.textContent);
          }
        `,
        );
      }
      if (name === "walkthrough") {
        await check(
          `opening links use the shared style (${scheme})`,
          `
          const links = [...document.querySelectorAll(".walkthrough-explanation a")];
          if (links.length !== 2) throw new Error("Missing TIL or BK attribution");
          for (const link of links) {
            if (!getComputedStyle(link).textDecorationLine.includes("underline")) throw new Error("Attribution lost its underline");
          }
          if (links[0].href !== "https://guidefari.com/bounded-concurrency-first/" || links[1].href !== "https://digitalgarden.bhekani.com/bounded-concurrency-first/") throw new Error("Wrong attribution targets");
        `,
        );
        await browser("set", "viewport", "390", "844");
        await check(
          `mobile opening keeps prose and controls on screen (${scheme})`,
          `
          for (const selector of [".walkthrough-explanation", ".walkthrough-controls"]) {
            const rect = document.querySelector(selector).getBoundingClientRect();
            if (rect.left < -1 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1) throw new Error("Mobile overflow: " + selector);
          }
        `,
        );
        await browser("screenshot", `/tmp/document-styles-${scheme}.png`);
        await browser("set", "viewport", "1440", "900");
      }
    }
  }
} finally {
  await browser("close");
}
