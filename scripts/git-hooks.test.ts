import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { pushChecks } from "./hook-plan";

const repository = new URL("..", import.meta.url).pathname;
const runner = join(repository, "scripts/git-hooks.ts");
const fixtures: Array<string> = [];

// Git hands hooks its own GIT_DIR, which would point these throwaway repositories at the real one.
for (const name of Object.keys(process.env).filter((key) => key.startsWith("GIT_"))) {
  Reflect.deleteProperty(process.env, name);
}

async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "here-hugo-hook-test-"));
  fixtures.push(root);
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  execFileSync("git", ["config", "user.name", "Hook Test"], { cwd: root });
  execFileSync("git", ["config", "user.email", "hook-test@example.invalid"], { cwd: root });
  for (const path of ["oxlint.config.ts", "oxlint.commit.config.ts", ".oxfmtrc.json"]) {
    await writeFile(join(root, path), await readFile(join(repository, path)));
  }
  await writeFile(join(root, "package.json"), '{"type":"module"}\n');
  await writeFile(join(root, "lint-baseline.json"), "{}\n");
  execFileSync("git", ["add", "."], { cwd: root });
  execFileSync("git", ["commit", "--quiet", "-m", "fixture"], { cwd: root });
  await symlink(join(repository, "node_modules"), join(root, "node_modules"), "dir");
  return root;
}

function hook(root: string, mode: string, input = "") {
  return spawnSync("bun", [runner, mode], { cwd: root, encoding: "utf8", input });
}

afterEach(async () => {
  for (const root of fixtures.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
});

describe("progressive check selection", () => {
  it("skips prose-only changes outside application content", () => {
    expect(
      pushChecks(["README.md", "packages/theme/README.md", "apps/research/README.md"]),
    ).toEqual([]);
    expect(pushChecks(["apps/research/src/content/reports/example.md"]).length).toBeGreaterThan(0);
  });

  it("checks shared telemetry and its consumers without builds", () => {
    const commands = pushChecks(["packages/telemetry/src/privacy.ts"]).map(({ command }) =>
      command.join(" "),
    );
    expect(commands).toContain("bun run lint");
    expect(commands).toContain("bun run --cwd apps/v2 typecheck");
    expect(commands).toContain("bun run --cwd apps/research test --maxWorkers=2");
    expect(commands).toContain("bun run --cwd packages/telemetry typecheck");
    expect(commands.some((command) => command.includes("build"))).toBe(false);
    expect(commands.some((command) => command.includes("apps/og-image"))).toBe(false);
  });

  it("limits application checks to the changed application", () => {
    const commands = pushChecks(["apps/research/src/app.ts"]).map(({ command }) =>
      command.join(" "),
    );
    expect(commands).toContain("bun run --cwd apps/research typecheck");
    expect(commands.some((command) => command.includes("apps/v2"))).toBe(false);
  });

  it("expands root toolchain changes and includes the hook integration tests", () => {
    const commands = pushChecks(["bun.lock"]).map(({ command }) => command.join(" "));
    expect(commands).toContain("bun run --cwd apps/og-image typecheck");
    expect(commands).toContain("bun run --cwd apps/discord-crosspost typecheck");
    expect(commands).toContain("bun --bun x --no-install vitest run --dir scripts --maxWorkers=2");
    expect(commands).not.toContain("bun run --cwd apps/v2 sync");
  });

  it("rechecks formatting and lint when their configuration changes", () => {
    expect(pushChecks([".oxfmtrc.json"]).map(({ label }) => label)).toContain(
      "apps/v2: check:walkthrough-format",
    );
    expect(pushChecks(["apps/research/.oxlintrc-gpu.json"]).map(({ label }) => label)).toContain(
      "Type-aware lint",
    );
  });
});

describe("real Git hook boundaries", () => {
  it("checks the staged blob, not a later unstaged edit, and preserves both", async () => {
    const root = await fixture();
    const valid = "export const answer = 42;\n";
    const invalid = "export const answer=42\n";
    await writeFile(join(root, "example.ts"), valid);
    execFileSync("git", ["add", "example.ts"], { cwd: root });
    await writeFile(join(root, "example.ts"), invalid);
    const before = execFileSync("git", ["write-tree"], { cwd: root, encoding: "utf8" });
    const result = hook(root, "pre-commit");
    expect(result.stderr + result.stdout).toContain("0 unbaselined findings");
    expect(result.status).toBe(0);
    expect(await readFile(join(root, "example.ts"), "utf8")).toBe(invalid);
    expect(execFileSync("git", ["show", ":example.ts"], { cwd: root, encoding: "utf8" })).toBe(
      valid,
    );
    expect(execFileSync("git", ["write-tree"], { cwd: root, encoding: "utf8" })).toBe(before);
  });

  it("rejects unformatted staged code even when the working copy is fixed", async () => {
    const root = await fixture();
    await writeFile(join(root, "example.ts"), "export const answer=42\n");
    execFileSync("git", ["add", "example.ts"], { cwd: root });
    await writeFile(join(root, "example.ts"), "export const answer = 42;\n");
    const result = hook(root, "pre-commit");
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain("example.ts");
  });

  it("rejects new staged lint findings", async () => {
    const root = await fixture();
    await writeFile(
      join(root, "example.ts"),
      "export function answer(value: boolean) {\n  if (value) return 42;\n  return 0;\n}\n",
    );
    execFileSync("git", ["add", "example.ts"], { cwd: root });
    const result = hook(root, "pre-commit");
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain("eslint(curly)");
  });

  it("honors the staged regression baseline rather than an unstaged replacement", async () => {
    const root = await fixture();
    await writeFile(
      join(root, "example.ts"),
      "export function answer(value: boolean) {\n  if (value) return 42;\n  return 0;\n}\n",
    );
    await writeFile(join(root, "lint-baseline.json"), '{"example.ts":{"eslint(curly)":1}}\n');
    execFileSync("git", ["add", "example.ts", "lint-baseline.json"], { cwd: root });
    await writeFile(join(root, "lint-baseline.json"), "{}\n");
    const result = hook(root, "pre-commit");
    expect(result.stdout + result.stderr).toContain("0 unbaselined findings");
    expect(result.status).toBe(0);
  });

  it("skips code tools for staged docs", async () => {
    const root = await fixture();
    await writeFile(join(root, "README.md"), "# Notes\n");
    execFileSync("git", ["add", "README.md"], { cwd: root });
    const result = hook(root, "pre-commit");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("no staged code");
  });

  it("allows branch deletions without running unrelated checks", async () => {
    const root = await fixture();
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    const result = hook(root, "pre-push", `(delete) ${"0".repeat(40)} refs/heads/old ${head}\n`);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("no affected code checks");
  });

  it("refuses to certify a different branch or dirty outgoing checkout", async () => {
    const root = await fixture();
    const first = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
    }).trim();
    await writeFile(join(root, "example.ts"), "export const answer = 42;\n");
    execFileSync("git", ["add", "example.ts"], { cwd: root });
    execFileSync("git", ["commit", "--quiet", "-m", "code"], { cwd: root });
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    expect(
      hook(root, "pre-push", `refs/heads/other ${first} refs/heads/other ${"0".repeat(40)}\n`)
        .stderr,
    ).toContain("Check out the branch");
    await writeFile(join(root, "example.ts"), "export const answer = 43;\n");
    const result = hook(root, "pre-push", `refs/heads/main ${head} refs/heads/main ${first}\n`);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("clean tracked checkout");
  });

  it("preserves an existing custom hook installation", async () => {
    const root = await fixture();
    execFileSync("git", ["config", "core.hooksPath", "custom-hooks"], { cwd: root });
    expect(hook(root, "install").status).toBe(1);
    expect(
      execFileSync("git", ["config", "--get", "core.hooksPath"], {
        cwd: root,
        encoding: "utf8",
      }).trim(),
    ).toBe("custom-hooks");
  });

  it("installs the repository hooks without replacing a default hook", async () => {
    const root = await fixture();
    await writeFile(join(root, ".git/hooks/pre-commit"), "#!/bin/sh\nexit 0\n");
    const blocked = hook(root, "install");
    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain("Existing pre-commit hook was preserved");
    await rm(join(root, ".git/hooks/pre-commit"));
    expect(hook(root, "install").status).toBe(0);
    expect(
      execFileSync("git", ["config", "--get", "core.hooksPath"], {
        cwd: root,
        encoding: "utf8",
      }).trim(),
    ).toBe(".githooks");
  });
});
