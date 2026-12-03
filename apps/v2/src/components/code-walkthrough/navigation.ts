import type { Frame } from "./schema";

export interface NavigationGroup {
  readonly key: string;
  readonly label: string;
  readonly start: number;
  readonly end: number;
}

export function navigationGroups(frames: ReadonlyArray<Pick<Frame, "title" | "group">>) {
  const groups: Array<NavigationGroup> = [];
  for (const [index, frame] of frames.entries()) {
    const key = frame.group ?? frame.title;
    const previous = groups.at(-1);
    if (previous?.key === key) {
      groups[groups.length - 1] = { ...previous, end: index + 1 };
    } else {
      groups.push({ key, label: frame.title, start: index, end: index + 1 });
    }
  }
  return groups;
}

export function sectionIndex(value: string, groups: ReadonlyArray<NavigationGroup>) {
  if (!/^\d+$/.test(value)) {
    return undefined;
  }
  const index = Number(value);
  if (!Number.isSafeInteger(index)) {
    return undefined;
  }
  return groups.some((group) => group.start === index) ? index : undefined;
}
