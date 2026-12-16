import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Schema } from "effect";
import { isCode, isFormattedCode, pushChecks } from "./hook-plan";
import { LintBaseline, LintReport, reportLint } from "./lint-report";

function git(root: string, ...args: Array<string>): string {
  const result = Bun.spawnSync(["git", ...args], { cwd: root, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.toString() || `git ${args[0]} failed`);
  }
  return result.stdout.toString();
}

async function run(root: string, command: ReadonlyArray<string>): Promise<void> {
  const child = Bun.spawn([...command], { cwd: root, stdout: "inherit", stderr: "inherit" });
  if ((await child.exited) !== 0) {
    throw new Error(`Failed: ${command.join(" ")}`);
  }
}

async function stagedChecks(root: string): Promise<void> {
  const paths = git(root, "diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z")
    .split("\0")
    .filter(isCode);
  if (paths.length === 0) {
    console.log("pre-commit: no staged code to check.");
    return;
  }
  const directory = await mkdtemp(join(tmpdir(), "here-hugo-commit-"));
  try {
    const metadata = [
      "package.json",
      ".gitignore",
      ".oxfmtrc.json",
      ".prettierignore",
      "oxlint.config.ts",
      "oxlint.commit.config.ts",
      "lint-baseline.json",
    ];
    const indexed = new Set(git(root, "ls-files", "-z").split("\0"));
    for (const path of new Set([...paths, ...metadata.filter((path) => indexed.has(path))])) {
      const destination = join(directory, path);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, git(root, "show", `:${path}`));
    }
    await symlink(join(root, "node_modules"), join(directory, "node_modules"), "dir");
    console.log(`pre-commit: checking ${paths.length} staged file(s), no type-checking or builds.`);
    const result = Bun.spawnSync(
      [
        join(root, "node_modules/.bin/oxlint"),
        "--config",
        "oxlint.commit.config.ts",
        "--threads=2",
        "--format=json",
        "--",
        ...paths,
      ],
      { cwd: directory, stdout: "pipe", stderr: "pipe" },
    );
    const output = result.stdout.toString();
    if (!output.trim()) {
      throw new Error(result.stderr.toString() || "Oxlint returned no diagnostics report.");
    }
    const report = Schema.decodeUnknownSync(Schema.fromJsonString(LintReport))(output);
    const baseline = Schema.decodeUnknownSync(Schema.fromJsonString(LintBaseline))(
      await Bun.file(join(directory, "lint-baseline.json")).text(),
    );
    if (!reportLint(report, baseline) || result.exitCode > 1) {
      throw new Error("Staged lint failed. Fix the staged files and stage the fixes.");
    }
    const formatted = paths.filter(isFormattedCode);
    if (formatted.length > 0) {
      await run(directory, [
        join(root, "node_modules/.bin/oxfmt"),
        "--check",
        "--threads=2",
        "--",
        ...formatted,
      ]);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function outgoingChecks(root: string, input: string): Promise<void> {
  const head = git(root, "rev-parse", "HEAD").trim();
  const paths = new Set<string>();
  for (const line of input.trim().split("\n").filter(Boolean)) {
    const fields = line.split(/\s+/);
    const [, local, , remote] = fields;
    if (
      fields.length !== 4 ||
      !local ||
      !remote ||
      !/^[\da-f]{40,64}$/.test(local) ||
      !/^[\da-f]{40,64}$/.test(remote)
    ) {
      throw new Error("Invalid pre-push ref update.");
    }
    if (/^0+$/.test(local)) {
      continue;
    }
    if (local !== head) {
      throw new Error(
        "Check out the branch being pushed so its checks validate the correct commit.",
      );
    }
    const changed = /^0+$/.test(remote)
      ? git(root, "ls-tree", "-r", "--name-only", "-z", local)
      : git(root, "diff", "--name-only", "--no-renames", "-z", remote, local);
    for (const path of changed.split("\0").filter(Boolean)) {
      paths.add(path);
    }
  }
  const checks = pushChecks([...paths]);
  if (checks.length === 0) {
    console.log("pre-push: no affected code checks.");
    return;
  }
  if (git(root, "diff", "--name-only", "HEAD").trim()) {
    throw new Error(
      "Pre-push checks need a clean tracked checkout to validate the outgoing commit. Commit your changes first; the hook will not stash or modify them.",
    );
  }
  for (const check of checks) {
    console.log(`pre-push: ${check.label}`);
    await run(root, check.command);
  }
  if (
    git(root, "rev-parse", "HEAD").trim() !== head ||
    git(root, "diff", "--name-only", "HEAD").trim()
  ) {
    throw new Error(
      "The checkout changed during pre-push checks. Push again after the edits are committed.",
    );
  }
}

function install(root: string): void {
  const configured = Bun.spawnSync(["git", "config", "--get", "core.hooksPath"], { cwd: root });
  const path = configured.stdout.toString().trim();
  if (path && resolve(root, path) !== join(root, ".githooks")) {
    throw new Error(`Existing hooksPath ${path} was preserved. Integrate .githooks manually.`);
  }
  if (!path) {
    for (const name of ["pre-commit", "pre-push"]) {
      const existing = git(root, "rev-parse", "--git-path", `hooks/${name}`).trim();
      if (existsSync(resolve(root, existing))) {
        throw new Error(`Existing ${name} hook was preserved. Integrate .githooks manually.`);
      }
    }
  }
  git(root, "config", "--local", "core.hooksPath", ".githooks");
  console.log("Installed progressive pre-commit and pre-push hooks.");
}

if (import.meta.main) {
  try {
    const root = git(process.cwd(), "rev-parse", "--show-toplevel").trim();
    switch (process.argv[2]) {
      case "install":
        install(root);
        break;
      case "pre-commit":
        await stagedChecks(root);
        break;
      case "pre-push":
        await outgoingChecks(root, await Bun.stdin.text());
        break;
      default:
        throw new Error("Expected install, pre-commit, or pre-push.");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Git hook failed.");
    process.exitCode = 1;
  }
}
