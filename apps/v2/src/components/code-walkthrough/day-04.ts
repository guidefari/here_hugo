import type { SourceFrame } from "./compile";
import { conclusion } from "./day-04-conclusion";
import { exampleFrames, exampleHoverSymbols } from "./day-04-examples";
import { httpFrames, httpHoverSymbols } from "./day-04-http";

export const day04HoverSymbols = [...httpHoverSymbols, ...exampleHoverSymbols];

const frames: ReadonlyArray<SourceFrame> = [
  ...httpFrames.map((frame, index) => {
    const prose = [
      { id: `http-${index}-setup`, text: frame.explanation },
      ...(frame.prose ?? []),
      { id: `http-${index}-result`, text: frame.implication },
    ];
    return {
      ...frame,
      prose,
      explanation: prose.map(({ text }) => text).join(" "),
      implication: "",
    };
  }),
  ...exampleFrames,
  conclusion(httpFrames, exampleFrames),
];

export const day04Frames = frames.map((frame) => ({
  ...frame,
  prose:
    frame.prose?.map((paragraph) => ({
      ...paragraph,
      id: `day04-${paragraph.id}`,
    })) ?? [],
}));
