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
      text: "The SSE parser finds the end of each event. The server’s reply reader checks for the provider’s completion event. Callers get a stream of text. They can trust a successful end without checking provider messages themselves.",
    },
    {
      id: "fallback",
      text: "Opening a reply can fail with Unavailable. That’s when the app can switch providers. Once the first words arrive, the stream can only report ReplyFailed. The app keeps the partial answer.",
    },
    {
      id: "recovery",
      text: "Starting a reply and watching it are separate operations. If the browser loses Wi-Fi, it can reconnect to the same reply without asking the model twice. Save the answer in batches so the browser can catch up even when the model pauses.",
    },
    {
      id: "sources",
      text: "Bonus examples: keep the latest search, stop fetching pages early, process a large export and drop stale prices from a live feed.",
    },
  ];
  return {
    title: "What happens when a reply stops halfway?",
    section: "Recap",
    filename: "",
    explanation: prose.map(({ text }) => text).join(" "),
    implication: "",
    prose,
    lines: [],
    focus: [],
    links: [
      link("SSE parser", http[1]),
      link("completion event", http[3]),
      link("switch providers", http[4]),
      link("reconnect to the same reply", http[5]),
      link("Save the answer in batches", examples[0]),
      link("latest search", examples[1]),
      link("stop fetching pages", examples[2]),
      link("process a large export", examples[3]),
      link("drop stale prices", examples[4]),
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
