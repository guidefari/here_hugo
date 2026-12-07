import type { SourceFrame } from "./compile";
import { day01Frames } from "./day-01";

const text = (frame: Omit<SourceFrame, "filename" | "lines" | "focus">): SourceFrame => ({
  ...frame,
  filename: "",
  lines: [],
  focus: [],
});

export const day01PostFrames: ReadonlyArray<SourceFrame> = [
  text({
    section: "The problem",
    title: "TypeScript's missing standard library",
    explanation:
      "I've heard a few people say this over the years: \"Effect is TypeScript's missing standard library.\" Over this series of posts, I'm going to try to show you why.",
    implication:
      "I've also said a few times that Effect is the first dependency I install in any new TypeScript codebase.",
  }),
  text({
    section: "The problem",
    title: "Retrying a GET",
    explanation: "I'll write it in plain TypeScript first, then with Effect.",
    points: [
      "One initial attempt plus up to three retries of an idempotent GET.",
      "Retry only errors thrown by fetch and HTTP 502, 503, or 504.",
      "Wait a random delay below 250ms, then 500ms, then 1s.",
      "Parse JSON after the retry, so a bad body never triggers another request.",
    ],
    implication: "",
  }),
  ...day01Frames,
  text({
    section: "Wrap up",
    title: "Less project-specific plumbing",
    links: [
      { text: "retry loop", target: "Compose them at the call site" },
      { text: "scheduling API", target: "Start the backoff at 250ms" },
      { text: "span lifecycle", target: "Trace the whole retried operation" },
    ],
    explanation:
      "Once a production app makes requests that need retries, someone has to settle these rules. A homegrown helper brings its own option names, defaults and edge cases to learn on the next project.",
    implication:
      "Effect supplies the retry loop, scheduling API and span lifecycle. We still choose the retry policy and what to record, but we don't have to design and maintain all that plumbing too. I can bring that knowledge to the next Effect codebase and get on with the domain and business logic.",
    docs: [
      { label: "Effect.retry", href: "https://effect.website/docs/v4/api/effect/Effect/#retry" },
      { label: "Schedule", href: "https://effect.website/docs/v4/api/effect/Schedule/" },
    ],
  }),
  text({
    section: "Wrap up",
    title: "Someone has to keep that list up to date",
    explanation:
      "Promise<Response> has no type parameter for rejections. You can list the possible errors yourself, in a doc comment or as an explicit Result union that TypeScript will check.",
    implication:
      "But when the function gains a new failure or a new dependency, someone has to update that list by hand. That takes discipline, and discipline doesn't scale.",
  }),
  text({
    section: "Wrap up",
    title: "Discipline doesn't scale",
    explanation:
      "Dillon Mulroy makes this point about server-side TypeScript around seven minutes into his Effect podcast episode: it works when everyone stays disciplined, and that doesn't hold across an organization.",
    implication:
      "We'll look at what an Effect actually is, and how to read its type signature, in a later post.",
    docs: [
      {
        label: "Dillon on the Effect podcast",
        href: "https://effect.website/podcast/episodes/from-skeptic-to-advocate-scaling-effect-at-vercel-with-dillon-mulroy",
        icon: "/walkthrough/effect.svg",
        description: "Full episode · Effect website",
      },
      {
        label: "Watch from 7:13",
        href: "https://youtu.be/rPKohHGPqCY?t=433",
        icon: "/walkthrough/youtube.ico",
        description: "YouTube · starts at 7:13",
      },
      {
        label: "Run both versions",
        href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-01-fetch-retry",
        icon: "/walkthrough/github.svg",
        description: "GitHub · runnable TypeScript examples",
      },
    ],
  }),
];
