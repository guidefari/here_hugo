export interface Origin {
  readonly href: string;
  readonly label: string;
}

const posts = new Map(
  Object.entries({
    "day-01": { day: 1, permalink: "/effect-pilled-day-1-typed-errors/" },
    "day-02": { day: 2, permalink: "/effect-pilled-day-2-cancellation/" },
    "day-03": { day: 3, permalink: "/effect-pilled-day-3-bounded-concurrency/" },
    "day-04": { day: 4, permalink: "/effect-pilled-day-4-streaming-http/" },
  }),
);

export const allSnapshots: Origin = { href: "/play/", label: "All snapshots" };

export function snapshotOrigin(snapshotId: string, from: string | null): Origin {
  const [prefix] = snapshotId.split("/");
  const post = prefix === undefined ? undefined : posts.get(prefix);
  if (!post) {
    return allSnapshots;
  }
  const step = from !== null && /^[1-9]\d{0,2}$/.test(from) ? Number(from) : undefined;
  return step === undefined || step === 1
    ? { href: post.permalink, label: `Day ${post.day}` }
    : { href: `${post.permalink}?step=${step}`, label: `Day ${post.day}, step ${step}` };
}
