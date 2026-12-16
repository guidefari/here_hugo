export interface HookCheck {
  readonly label: string;
  readonly command: ReadonlyArray<string>;
}

export const isCode = (path: string) => /\.(?:[cm]?[jt]sx?|astro)$/.test(path);
export const isFormattedCode = (path: string) => /\.[cm]?[jt]sx?$/.test(path);

export function pushChecks(paths: ReadonlyArray<string>): ReadonlyArray<HookCheck> {
  const relevant = paths.filter(
    (path) => !/\.(?:md|txt)$/.test(path) || /^apps\/(?:v2|research)\/src\/content\//.test(path),
  );
  const has = (prefix: string) => relevant.some((path) => path.startsWith(prefix));
  const global = relevant.some((path) =>
    /^(?:package\.json|bun\.lock|tsconfig[^/]*\.json|oxlint[^/]*|\.oxfmtrc[^/]*|lint-baseline\.json)$/.test(
      path,
    ),
  );
  const shared = global || has("packages/");
  const blog = shared || has("apps/v2/");
  const research = shared || has("apps/research/");
  const checks: Array<HookCheck> = [];
  const lint =
    global ||
    relevant.some(isCode) ||
    relevant.some((path) => /(?:^|\/)(?:tsconfig[^/]*|\.oxlintrc[^/]*)\.json$/.test(path));
  const add = (label: string, ...command: Array<string>) => checks.push({ label, command });
  const workspace = (path: string, script: string, ...args: Array<string>) =>
    add(`${path}: ${script}`, "bun", "run", "--cwd", path, script, ...args);

  if (lint) {
    add("Type-aware lint", "bun", "run", "lint");
  }
  if (blog) {
    if (!lint) {
      workspace("apps/v2", "sync");
    }
    workspace("apps/v2", "typecheck");
    workspace("apps/v2", "test", "--maxWorkers=2");
    workspace("apps/v2", "check:walkthrough-format", "--threads=2");
    add("Effect lint", "bun", "run", "lint:effect", "--threads=2");
    add("Day 3 Effect lint", "bun", "run", "lint:effect:day-03", "--threads=2");
    add("Effect lint contract", "bun", "run", "check:effect-lint");
  }
  if (research) {
    workspace("apps/research", "typecheck");
    workspace("apps/research", "test", "--maxWorkers=2");
  }
  if (global || has("packages/telemetry/")) {
    workspace("packages/telemetry", "typecheck");
    workspace("packages/telemetry", "test", "--maxWorkers=2");
  }
  for (const app of ["discord-crosspost", "og-image"]) {
    if (global || has(`apps/${app}/`)) {
      workspace(`apps/${app}`, "typecheck");
      workspace(`apps/${app}`, "test");
    }
  }
  if (global || has("apps/content-cli/")) {
    add("Content CLI types and tags", "bun", "run", "content:check");
    add("Content CLI tests", "bun", "run", "content:test", "--maxWorkers=2");
  } else if (has("apps/v2/src/content/")) {
    add("Content tags", "bun", "run", "content:lint-tags");
  }
  if (global || has("infra/") || has("alchemy.")) {
    add("State tests", "bun", "run", "state:test", "--maxWorkers=2");
  }
  if (global || has("scripts/") || has(".githooks/") || has("alchemy.") || has("infra/")) {
    add("Hook types", "bun", "run", "hooks:typecheck");
    add(
      "Script tests",
      "bun",
      "--bun",
      "x",
      "--no-install",
      "vitest",
      "run",
      "--dir",
      "scripts",
      "--maxWorkers=2",
    );
  }
  return checks;
}
