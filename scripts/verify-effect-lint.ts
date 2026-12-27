import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Schema } from "effect";

const root = fileURLToPath(new URL("..", import.meta.url));
const directory = await mkdtemp(join(tmpdir(), "here-effect-lint-"));
const Report = Schema.Struct({
  diagnostics: Schema.Array(Schema.Struct({ code: Schema.String })),
});

try {
  await symlink(join(root, "node_modules"), join(directory, "node_modules"));
  await Bun.write(join(directory, "package.json"), JSON.stringify({ type: "module" }));
  await Bun.write(
    join(directory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: "ESNext",
        module: "ESNext",
        moduleResolution: "Bundler",
        skipLibCheck: true,
        types: [],
      },
      files: ["probe.ts"],
    }),
  );
  const probe = join(directory, "probe.ts");
  for (const example of [
    {
      name: "valid",
      statement: "export const program = Effect.succeed(1);",
      diagnostic: undefined,
    },
    {
      name: "floating",
      statement: "Effect.succeed(1);",
      diagnostic: "effecttsgo(floating-effect)",
    },
    {
      name: "implicit concurrency",
      statement: "export const program = Effect.forEach([1, 2], (id) => Effect.succeed(id));",
      diagnostic: "effecttsgo(missing-concurrency-option)",
    },
  ]) {
    await Bun.write(probe, `import { Effect } from "effect";\n${example.statement}\n`);
    const child = Bun.spawn(
      [
        "bun",
        "x",
        "--no-install",
        "effect-tsgo",
        "--tsrs-lint",
        "oxlint",
        "--type-aware",
        "--deny-warnings",
        "--config",
        join(root, "oxlint.effect.json"),
        probe,
        "--format=json",
      ],
      { cwd: directory, stdout: "pipe", stderr: "pipe" },
    );
    const [output, error, exit] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (!output.trim()) {
      throw new Error(`Effect lint probe produced no report: ${error}`);
    }
    const report = Schema.decodeUnknownSync(Schema.fromJsonString(Report))(output);
    const detected = report.diagnostics.some(({ code }) => code === example.diagnostic);
    const failed =
      example.diagnostic === undefined
        ? exit !== 0 || report.diagnostics.length !== 0
        : exit === 0 || !detected;
    if (failed) {
      throw new Error(`Effect lint probe failed (${example.name}): ${output}\n${error}`);
    }
  }
  console.log(
    "Effect type-aware lint detects floating Effects and implicit concurrency, and accepts a valid program.",
  );
} finally {
  await rm(directory, { recursive: true, force: true });
}
