import { Schema } from "effect";

const thumbnail = Schema.decodeUnknownSync(Schema.Struct({ thumbnail_url: Schema.String }));
const pending = new Map<string, Promise<string | null>>();
let cooldown = 0;

async function lookup(id: string) {
  const query = new URLSearchParams({ url: `https://open.spotify.com/track/${id}` });
  const response = await fetch(`https://open.spotify.com/oembed?${query}`, {
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  if (response.status === 429) {
    cooldown = Date.now() + 1000 * (Number(response.headers.get("retry-after")) || 60);
  }
  if (!response.ok) {
    return null;
  }
  const { pathname } = new URL(thumbnail(await response.json()).thumbnail_url);
  if (!/^\/image\/[a-f0-9]{40}$/i.test(pathname)) {
    return null;
  }
  return `https://i.scdn.co${pathname.replace("ab67616d00001e02", "ab67616d0000b273")}`;
}

export function findArtwork(id: string) {
  const current = pending.get(id);
  if (current) {
    return current;
  }
  if (Date.now() < cooldown || pending.size >= 24) {
    return Promise.resolve(null);
  }
  const request = lookup(id)
    .catch(() => null)
    .finally(() => pending.delete(id));
  pending.set(id, request);
  return request;
}
