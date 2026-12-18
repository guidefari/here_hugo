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
      text: "Both readers use the same SSE parser to find the end of each event. The chat app still needs a completion event to know when the answer is done.",
    },
    {
      id: "cleanup",
      text: "The app uses `Stream` to read the answer and release the reader when you press Stop. It can switch providers before the first word. After that, it keeps the partial answer.",
    },
    {
      id: "recovery",
      text: "If the browser loses its connection, subscribe to the same reply again. If generation fails, Retry can start a separate reply and preserve the unfinished one.",
    },
    {
      id: "timing",
      text: "The search box keeps only the latest request. The chat app can save the answer so far when a batch fills, the timer expires or the stream ends.",
    },
    {
      id: "sources",
      text: "You can also stop fetching pages early, track progress, process a large export, poll for changes and unsubscribe when you leave a screen.",
    },
  ];
  return {
    title: "What does Stream handle?",
    section: "Recap",
    filename: "",
    explanation: prose.map(({ text }) => text).join(" "),
    implication: "",
    prose,
    lines: [],
    focus: [],
    links: [
      link("SSE parser", http[1]),
      link("read the answer", http[3]),
      link("press Stop", http[4]),
      link("completion event", http[5]),
      link("subscribe to the same reply", http[6]),
      link("start a separate reply", http[7]),
      link("switch providers", http[8]),
      link("latest request", examples[0]),
      link("save the answer", examples[1]),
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
