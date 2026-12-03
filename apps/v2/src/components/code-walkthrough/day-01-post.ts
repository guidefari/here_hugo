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
    title: "TypeScript's missing standard library",
    explanation:
      "I've heard a few people say this over the years: \"Effect is TypeScript's missing standard library.\" Over this series of posts, I'm going to try to show you why.",
    implication:
      "I've also said a few times that Effect is the first dependency I install in any new TypeScript codebase.",
  }),
  text({
    title: "First up: retrying a failed GET",
    explanation:
      "And keeping track of what can go wrong. We'll build the same retry policy twice, plain TypeScript first, then Effect.",
    points: [
      "One initial attempt plus up to three retries of an idempotent GET.",
      "Retry only rejected fetches and HTTP 502, 503, or 504.",
      "Wait a random delay below 250ms, then 500ms, then 1s.",
      "Parse JSON after the retry, so a bad body never triggers another request.",
    ],
    implication: "",
  }),
  ...day01Frames,
  text({
    title: "Someone has to keep that list up to date",
    explanation:
      "Promise<Response> has no type parameter for rejections. You can list the possible errors yourself, in a doc comment or as an explicit Result union that TypeScript will check.",
    implication:
      "But when the function gains a new failure or a new dependency, someone has to update that list by hand. That takes discipline, and discipline doesn't scale.",
  }),
  text({
    title: "Discipline doesn't scale",
    explanation:
      "Dillon Mulroy makes this point about server-side TypeScript around seven minutes into his Effect podcast episode: it works when everyone stays disciplined, and that doesn't hold across an organization.",
    implication:
      "We'll look at what an Effect actually is, and how to read its type signature, in a later post.",
    docs: [
      {
        label: "Dillon Mulroy on the Effect podcast",
        href: "https://effect.website/podcast/episodes/from-skeptic-to-advocate-scaling-effect-at-vercel-with-dillon-mulroy",
      },
      { label: "Watch from 7:13", href: "https://youtu.be/rPKohHGPqCY?t=433" },
      {
        label: "Run both versions in the examples repo",
        href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-01-fetch-retry",
      },
    ],
  }),
];
