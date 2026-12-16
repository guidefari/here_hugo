export interface TabState {
  readonly paths: ReadonlyArray<string>;
  readonly active: string | null;
}

export interface TabLabel {
  readonly name: string;
  readonly hint: string | null;
}

export function openTab(state: TabState, path: string): TabState {
  if (state.paths.includes(path)) {
    return { ...state, active: path };
  }
  const after = state.active === null ? -1 : state.paths.indexOf(state.active);
  const index = after === -1 ? state.paths.length : after + 1;
  return {
    paths: [...state.paths.slice(0, index), path, ...state.paths.slice(index)],
    active: path,
  };
}

export function closeTab(state: TabState, path: string): TabState {
  const index = state.paths.indexOf(path);
  if (index === -1 || state.paths.length === 1) {
    return state;
  }
  const paths = state.paths.filter((candidate) => candidate !== path);
  if (state.active !== path) {
    return { paths, active: state.active };
  }
  return { paths, active: paths[Math.min(index, paths.length - 1)] ?? null };
}

function directories(path: string): ReadonlyArray<string> {
  return path.split("/").slice(0, -1).reverse();
}

const name = (path: string) => path.split("/").at(-1) ?? path;

export function tabLabels(paths: ReadonlyArray<string>): ReadonlyMap<string, TabLabel> {
  const labels = new Map<string, TabLabel>();
  for (const path of paths) {
    const twins = paths.filter((other) => other !== path && name(other) === name(path));
    if (twins.length === 0) {
      labels.set(path, { name: name(path), hint: null });
      continue;
    }
    const own = directories(path);
    const depth = own.findIndex((_, index) =>
      twins.every(
        (twin) =>
          directories(twin)
            .slice(0, index + 1)
            .join("/") !== own.slice(0, index + 1).join("/"),
      ),
    );
    const parts = own.slice(0, depth === -1 ? own.length : depth + 1).reverse();
    labels.set(path, { name: name(path), hint: parts.length > 0 ? parts.join("/") : "root" });
  }
  return labels;
}
