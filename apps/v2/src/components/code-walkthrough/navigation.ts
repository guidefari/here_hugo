import type { Frame } from "./schema";

export interface StepSection {
  readonly label: string | undefined;
  readonly start: number;
  readonly end: number;
}

export function stepSections(frames: ReadonlyArray<Pick<Frame, "section">>) {
  const sections: Array<StepSection> = [];
  for (const [index, frame] of frames.entries()) {
    const previous = sections.at(-1);
    if (previous && previous.label === frame.section) {
      sections[sections.length - 1] = { ...previous, end: index + 1 };
    } else {
      sections.push({ label: frame.section, start: index, end: index + 1 });
    }
  }
  return sections;
}

export function sectionAt(sections: ReadonlyArray<StepSection>, index: number) {
  return sections.find((section) => index >= section.start && index < section.end);
}

export function inSection<A extends { readonly section?: string }>(
  label: string,
  frames: ReadonlyArray<A>,
): ReadonlyArray<A> {
  return frames.map((frame) => ({ ...frame, section: label }));
}
