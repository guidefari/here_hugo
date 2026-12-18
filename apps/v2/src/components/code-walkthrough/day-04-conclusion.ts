import type { SourceFrame } from "./compile";

function link(text: string, frame: SourceFrame | undefined) {
  if (!frame) {
    throw new Error(`Missing Day 4 example for ${text}`);
  }
  return frame.technology
    ? { text, target: frame.title, technology: frame.technology }
    : { text, target: frame.title };
}

export function conclusion(
  http: ReadonlyArray<SourceFrame>,
  examples: ReadonlyArray<SourceFrame>,
): SourceFrame {
  const prose = [
    {
      id: "answer",
      text: "Both readers used the same SSE parser. It tells us where each event ends. The chat app still needs a completion event to know when the answer is done.",
    },
    {
      id: "cleanup",
      text: "We let `Stream` read the answer and release the reader when someone pressed Stop. We could switch providers before the first word. After that, we kept the partial answer.",
    },
    {
      id: "timing",
      text: "For search, we kept only the latest request. We saved the answer so far when a batch filled, the timer expired or the stream ended.",
    },
    {
      id: "sources",
      text: "We could stop fetching pages early, track progress, process a large export, poll for changes and unsubscribe when we left a screen. Each time, we chose what to consume and when to stop.",
    },
  ];
  return {
    title: "What did Stream give us?",
    section: "What Stream buys us",
    filename: "",
    explanation: prose.map(({ text }) => text).join(" "),
    implication: "",
    prose,
    lines: [],
    focus: [],
    links: [
      link("SSE parser", http[1]),
      link("read the answer", http[3]),
      link("pressed Stop", http[5]),
      link("completion event", http[7]),
      link("switch providers", http[9]),
      link("latest request", examples[0]),
      link("saved the answer", examples[1]),
      link("stop fetching pages", examples[2]),
      link("track progress", examples[3]),
      link("process a large export", examples[4]),
      link("poll for changes", examples[5]),
      link("unsubscribe", examples[6]),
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
