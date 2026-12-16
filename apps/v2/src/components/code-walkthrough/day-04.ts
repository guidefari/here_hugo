import type { SourceFrame } from "./compile";
import { conclusion } from "./day-04-conclusion";
import { exampleFrames, exampleHoverSymbols } from "./day-04-examples";
import { httpFrames, httpHoverSymbols } from "./day-04-http";

export const day04HoverSymbols = [...httpHoverSymbols, ...exampleHoverSymbols];

export const day04Frames: ReadonlyArray<SourceFrame> = [
  ...httpFrames.map((frame, index) => ({
    ...frame,
    prose: [
      { id: `http-${index}-setup`, text: frame.explanation },
      { id: `http-${index}-result`, text: frame.implication },
    ],
    explanation: `${frame.explanation} ${frame.implication}`,
    implication: "",
  })),
  ...exampleFrames,
  conclusion(httpFrames, exampleFrames),
];
