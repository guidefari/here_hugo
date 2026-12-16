const origin = process.argv[2] ?? "https://hugo.localhost";
const session = `playground-tree-${process.pid}`;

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

const shadow = 'document.querySelector("file-tree-container")?.shadowRoot';
const row = (path: string) => `${shadow}?.querySelector('[data-item-path="${path}"]')`;

async function check(name: string, script: string) {
  await browser("eval", `(() => { ${script}; return true; })()`);
  console.log(`✓ ${name}`);
}

async function waitForRow(path: string) {
  await browser("wait", "--fn", `${row(path)} !== undefined && ${row(path)} !== null`);
}

async function treeRef(name: string) {
  const snapshot = await browser("snapshot", "-i");
  const item = snapshot
    .split("\n")
    .find((line) => line.trimStart().startsWith(`- treeitem ${JSON.stringify(name)} `));
  const ref = /\bref=(e\d+)\]/.exec(item ?? "")?.[1];
  if (!ref) {
    throw new Error(`Missing tree item: ${name}\n${snapshot}`);
  }
  return `@${ref}`;
}

try {
  await browser("set", "viewport", "1440", "900");
  await browser("open", `${origin}/play/?snapshot=day-03/10-effect-foreach`);
  await waitForRow("src/products/import-products.ts");
  await check(
    "renders real nested source and simulation folders",
    `
    const operation = ${row("src/products/import-products.ts")};
    if (operation?.getAttribute("aria-level") !== "3") throw new Error("Expected nested operation");
    if (!${row("simulation/supplier.ts")}) throw new Error("Missing simulation folder");
  `,
  );

  await browser("find", "role", "button", "click", "--name", "Collapse all folders");
  await browser("wait", "--fn", `${row("src/")}?.getAttribute("aria-expanded") === "false"`);
  await check(
    "collapse all hides nested files without closing the editor",
    `
    if (${row("src/index.ts")}) throw new Error("Source file still visible");
    if (document.querySelector(".playground-tab[data-active]")?.dataset.path !== "src/index.ts") {
      throw new Error("Collapsing changed the open file");
    }
  `,
  );

  await browser("focus", await treeRef("src"));
  await browser("press", "ArrowRight");
  await waitForRow("src/index.ts");
  await browser("press", "ArrowLeft");
  await browser("wait", "--fn", `${row("src/")}?.getAttribute("aria-expanded") === "false"`);
  console.log("✓ arrow keys expand and collapse folders");

  await browser("find", "role", "button", "click", "--name", "Expand all folders");
  await waitForRow("src/products/import-products.ts");
  await browser("click", await treeRef("import-products.ts"));
  await check(
    "selecting a nested file opens its actual source",
    `
    if (document.querySelector(".playground-tab[data-active]")?.dataset.path !== "src/products/import-products.ts") {
      throw new Error("Wrong file opened");
    }
    if (${row("src/products/import-products.ts")}?.getAttribute("aria-selected") !== "true") {
      throw new Error("Selection not reflected in tree");
    }
  `,
  );

  await browser("open", `${origin}/play/?snapshot=day-03/04-worker-pool`);
  await waitForRow("main.ts");
  await check(
    "flat snapshots disable the folder control",
    `
    if (!document.querySelector("[data-play-toggle-files]").disabled) throw new Error("Folder control enabled without folders");
  `,
  );
  await browser(
    "open",
    `${origin}/play/?snapshot=day-03/10-effect-foreach&file=src/products/import-products.ts`,
  );
  await waitForRow("src/products/import-products.ts");

  await browser("set", "viewport", "390", "844");
  await check(
    "mobile explorer stays within the viewport",
    `
    if (document.documentElement.scrollWidth > innerWidth) throw new Error("Horizontal overflow");
    const files = document.querySelector("[data-play-files]");
    if (files.getBoundingClientRect().height > 224) throw new Error("Explorer is too tall");
  `,
  );
  await browser("find", "role", "button", "click", "--name", "Collapse all folders");
  await browser("wait", "--fn", `${row("src/")}?.getAttribute("aria-expanded") === "false"`);
  await check(
    "mobile explorer shrinks when its folders collapse",
    `
    if (document.querySelector("[data-play-files]").getBoundingClientRect().height >= 224) {
      throw new Error("Explorer height did not update");
    }
  `,
  );
} finally {
  await browser("close");
}
