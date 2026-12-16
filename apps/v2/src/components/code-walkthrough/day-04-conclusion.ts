import type { SourceFrame } from "./compile";

const links = (frames: ReadonlyArray<SourceFrame>, labels: ReadonlyArray<string>) =>
  frames.flatMap((frame, index) => {
    const text = labels[index];
    return text === undefined ? [] : [{ text, target: frame.title, technology: frame.technology }];
  });

export function conclusion(
  http: ReadonlyArray<SourceFrame>,
  examples: ReadonlyArray<SourceFrame>,
): SourceFrame {
  const prose = [
    {
      id: "answer",
      text: "We streamed an LLM answer as SSE bytes. The TypeScript reader and Effect reader decoded text and framed events with the shared parser, not network chunks.",
    },
    {
      id: "cleanup",
      text: "On Stop, TypeScript wired abort and cleanup; Effect used scoped interruption. A TypeScript disconnect or Effect disconnect left a partial answer, not a complete one.",
    },
    {
      id: "breadth",
      text: "Stream also handles search debounce and latest results, size/time batches, pagination with early stop, job progress with scan, bounded NDJSON processing, polling for changes and live subscriptions. These operators replace loops and lifecycle bookkeeping we would otherwise maintain.",
    },
  ];
  return {
    title: "TL;DR",
    section: "What Stream buys us",
    filename: "",
    explanation: prose.map(({ text }) => text).join(" "),
    implication: "",
    prose,
    lines: [],
    focus: [],
    links: [
      ...links(http, [
        "an LLM answer",
        "the shared parser",
        "TypeScript reader",
        "Effect reader",
        "TypeScript wired abort and cleanup",
        "Effect used scoped interruption",
        "TypeScript disconnect",
        "Effect disconnect",
      ]),
      ...links(examples, [
        "search debounce and latest results",
        "size/time batches",
        "pagination with early stop",
        "job progress with scan",
        "bounded NDJSON processing",
        "polling for changes",
        "live subscriptions",
      ]),
    ],
    docs: [
      {
        label: "Effect v4 Stream",
        href: "https://effect.website/docs/v4/api/effect/Stream/",
        icon: "/walkthrough/effect.svg",
        description: "Stream operators, resource management and consumption",
      },
      {
        label: "MDN: Using readable streams",
        href: "https://developer.mozilla.org/en-US/docs/Web/API/Streams_API/Using_readable_streams",
        description: "Read, decode and cancel browser streams",
      },
      {
        label: "MDN: Server-sent event format",
        href: "https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events#event_stream_format",
        description: "UTF-8 text, event fields and blank-line boundaries",
      },
    ],
  };
}
