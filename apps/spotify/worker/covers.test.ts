import { Miniflare } from "miniflare";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { isCoverSource } from "../shared/cover-source";
import { artworkArchive, coverByteLimit, covers } from "./covers";
import type { CoverBucket, CoverUpstream } from "./covers";
import worker from "./index";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "covers",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { COVERS: { type: "r2", name: "covers-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const bucket = await runtime.getR2Bucket("COVERS");
beforeEach(async () => {
  const listed = await bucket.list();
  await Promise.all(listed.objects.map((object) => bucket.delete(object.key)));
});
afterEach(() => vi.unstubAllGlobals());

const id = "4aawyAB9vmqN3uQ7FjRGTy";
const small = `https://i.scdn.co/image/ab67616d00001e02${"a".repeat(24)}`;
const large = `https://i.scdn.co/image/ab67616d0000b273${"a".repeat(24)}`;
const apple = "https://is1-ssl.mzstatic.com/image/thumb/Music/v4/ab/cover.jpg/240x240bb.jpg";
const mosaic = `https://mosaic.scdn.co/640/${"b".repeat(160)}`;

const jpeg = (body: BodyInit = "jpeg-bytes", headers: Record<string, string> = {}) =>
  new Response(body, { headers: { "Content-Type": "image/jpeg", ...headers } });
const embed = (thumbnail = small) => Response.json({ thumbnail_url: thumbnail });

function upstream(
  respond: (input: string) => Response | Promise<Response> = (input) =>
    input.startsWith("https://open.spotify.com/oembed") ? embed() : jpeg(),
) {
  const calls: Array<string> = [];
  const redirects: Array<string | undefined> = [];
  const source: CoverUpstream = {
    fetch: async (input, init) => {
      calls.push(input);
      redirects.push(init.redirect);
      return respond(input);
    },
  };
  return { calls, redirects, source };
}

const request = (path: string, init?: RequestInit) =>
  new Request(`https://music.test/api/covers/${path}`, init);
const image = (src: string, size?: string) =>
  `image?${new URLSearchParams(size === undefined ? { src } : { src, size })}`;
const get = (path: string, source: CoverUpstream, init?: RequestInit) =>
  covers(request(path, init), bucket, source);
const keys = async () => (await bucket.list()).objects.map((object) => object.key).sort();

it("shares track lookups between the listening pages and the cover route", async () => {
  const pending: Array<Promise<void>> = [];
  const archive = artworkArchive(bucket, (task) => pending.push(task));
  const track = `spotify:track:${id}`;
  expect(await archive?.read(track)).toBeNull();
  archive?.save(track, small);
  archive?.save("lastfm:one", small);
  await Promise.all(pending);
  expect(pending).toHaveLength(1);
  expect(await archive?.read(track)).toBe(small);
  expect(await archive?.read("lastfm:one")).toBeNull();
  const provider = upstream();
  expect((await get(`spotify/track/${id}`, provider.source)).status).toBe(200);
  expect(provider.calls).toEqual([small]);
  expect(artworkArchive(undefined, () => {})).toBeUndefined();
});

it("archives an image on the first request and serves it from the bucket afterwards", async () => {
  const provider = upstream();
  const first = await get(image(small), provider.source);
  expect(first.status).toBe(200);
  expect(await first.text()).toBe("jpeg-bytes");
  expect(Object.fromEntries(first.headers)).toMatchObject({
    "content-type": "image/jpeg",
    "cache-control": "public, max-age=31536000, immutable",
    "content-security-policy": "default-src 'none'",
    "x-content-type-options": "nosniff",
  });
  expect(first.headers.get("ETag")).toMatch(/^"[a-f0-9]{64}"$/);
  const [key = ""] = await keys();
  expect(key).toMatch(/^images\/[a-f0-9]{64}$/);
  const stored = await bucket.head(key);
  expect(stored?.httpMetadata?.contentType).toBe("image/jpeg");
  expect(stored?.customMetadata?.["source"]).toBe(small);
  expect(Date.parse(stored?.customMetadata?.["archivedAt"] ?? "")).toBeGreaterThan(0);
  const second = await get(image(small), provider.source);
  expect(await second.text()).toBe("jpeg-bytes");
  expect(second.headers.get("Content-Type")).toBe("image/jpeg");
  expect(provider.calls).toEqual([small]);
  expect(provider.redirects).toEqual(["manual"]);
});

it("stores one copy of a Spotify image whichever host names it", async () => {
  const provider = upstream();
  const mirror = small.replace("i.scdn.co", "image-cdn-ak.spotifycdn.com");
  expect((await get(image(small), provider.source)).status).toBe(200);
  expect((await get(image(mirror), provider.source)).status).toBe(200);
  expect(await keys()).toHaveLength(1);
  expect(provider.calls).toEqual([small]);
});

it.each(["album", "track"])("resolves a Spotify %s once and reuses the mapping", async (kind) => {
  const provider = upstream();
  const path = `spotify/${kind}/${id}`;
  const first = await get(path, provider.source);
  expect(first.status).toBe(200);
  expect(first.headers.get("Cache-Control")).toBe("public, max-age=2592000");
  const lookup = `https://open.spotify.com/oembed?url=${encodeURIComponent(`spotify:${kind}:${id}`)}`;
  expect(provider.calls).toEqual([lookup, small]);
  const mapping = await bucket.get(`spotify/${kind}/${id}.json`);
  expect(await mapping?.json()).toMatchObject({ source: small });
  expect((await get(path, provider.source)).status).toBe(200);
  expect(provider.calls).toHaveLength(2);
  expect((await get(`${path}?size=640`, provider.source)).status).toBe(200);
  expect(provider.calls).toEqual([lookup, small, large]);
});

it.each([
  [small, "640", large],
  [large, undefined, small],
  [large, "640", large],
  [small.replace("00001e02", "00004851"), "300", small],
  [small.replace("ab67616d00001e02", "ab6761610000e5eb"), "640", ""],
  [mosaic, "300", ""],
  [apple, "640", ""],
  ["https://f4.bcbits.com/img/0022633971_10.jpg", "640", ""],
  ["https://f4.bcbits.com/img/0022633971_21.png", "300", ""],
  [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Def_Jam_Recordings.svg/330px-Def_Jam_Recordings.svg.png",
    "300",
    "",
  ],
])("picks the variant of %s for size %s", async (source, size, expected) => {
  const provider = upstream();
  expect((await get(image(source, size), provider.source)).status).toBe(200);
  expect(provider.calls).toEqual([expected || source]);
});

it.each([
  "http://i.scdn.co/image/" + "a".repeat(40),
  "https://evil.example/image/" + "a".repeat(40),
  "https://i.scdn.co.evil.example/image/" + "a".repeat(40),
  "https://user@i.scdn.co/image/" + "a".repeat(40),
  "https://user:pass@is1.mzstatic.com/image/a.jpg",
  "https://i.scdn.co:8443/image/" + "a".repeat(40),
  "https://i.scdn.co:443/image/" + "a".repeat(40),
  "https://is1.mzstatic.com:444/image/a.jpg",
  "https://I.SCDN.CO/image/" + "a".repeat(40),
  "https://i.scdn.co/image/" + "a".repeat(40) + "?x=1",
  "https://i.scdn.co/image/" + "a".repeat(39),
  "https://is1.mzstatic.com/image/../secret",
  "https://is1.mzstatic.com/image/%2e%2e/secret",
  "https://is1.mzstatic.com/image/a%2F..%2Fsecret",
  "https://is1.mzstatic.com/image/%252e%252e/secret",
  "https://is1.mzstatic.com/image/a.jpg#x",
  String.raw`https://is1.mzstatic.com\@evil.example/image/a.jpg`,
  "https://cdn.goosebumps.fm/user-content/public/a.jpg",
  "https://f4.bcbits.com/img/a1_10.jpg",
  "https://f4.bcbits.com/img/0022633971_10.jpg?x=1",
  "https://f4.bcbits.com/img/0022633971_10.svg",
  "https://f4.bcbits.com/img/0022633971_99.jpg",
  "https://f4.bcbits.com.evil.example/img/0022633971_10.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Def_Jam_Recordings.svg/330px-Other.svg.png",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Def_Jam_Recordings.svg/1200px-Def_Jam_Recordings.svg.png",
  "https://upload.wikimedia.org/wikipedia/commons/6/64/Def_Jam_Recordings.svg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/a%2F..%2Fb/330px-a%2F..%2Fb",
  "https://127.0.0.1/image/a.jpg",
  "file:///etc/passwd",
  "not a url",
  "",
])("refuses to fetch %s", async (src) => {
  const provider = upstream();
  expect(isCoverSource(src)).toBe(false);
  const response = await get(image(src), provider.source);
  expect(response.status).toBe(400);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(provider.calls).toEqual([]);
});

it.each([small, large, apple, mosaic])("allows %s", (src) => {
  expect(isCoverSource(src)).toBe(true);
});

it.each([
  [`spotify/album/${id}?size=100`, 400],
  [`spotify/album/${id}?size=`, 400],
  [`spotify/album/${id}?size=300&size=300`, 400],
  [`spotify/album/${id}?src=x`, 400],
  [`spotify/album/${id}?extra=1`, 400],
  [`spotify/album/short`, 400],
  [`spotify/album/${"%".repeat(2)}${"a".repeat(20)}`, 400],
  [`spotify/artist/${id}`, 404],
  [`spotify/album/${id}/more`, 404],
  [`elsewhere`, 404],
  [`image`, 400],
  [`${image(small)}&src=${encodeURIComponent(small)}`, 400],
  [`${image(small)}&v=2`, 400],
  [image(small, "301"), 400],
])("rejects %s with %i", async (path, status) => {
  const provider = upstream();
  expect((await get(path, provider.source)).status).toBe(status);
  expect(provider.calls).toEqual([]);
});

it("allows only GET and HEAD", async () => {
  const provider = upstream();
  const post = await get(image(small), provider.source, { method: "POST" });
  expect(post.status).toBe(405);
  expect(post.headers.get("Allow")).toBe("GET, HEAD");
  const head = await get(image(small), provider.source, { method: "HEAD" });
  expect(head.status).toBe(200);
  expect(head.headers.get("Content-Type")).toBe("image/jpeg");
  expect(await head.text()).toBe("");
});

it("answers a matching ETag with 304", async () => {
  const provider = upstream();
  const etag = (await get(image(small), provider.source)).headers.get("ETag") ?? "";
  const response = await get(image(small), provider.source, {
    headers: { "If-None-Match": `"other", W/${etag}` },
  });
  expect(response.status).toBe(304);
  expect(response.headers.get("ETag")).toBe(etag);
  expect(await response.text()).toBe("");
});

it.each([
  ["a redirect", () => new Response(null, { status: 302, headers: { Location: large } }), 502],
  ["a rate limit", () => new Response(null, { status: 429 }), 502],
  ["a server error", () => new Response(null, { status: 500 }), 502],
  ["a timeout", () => Promise.reject(new DOMException("slow", "TimeoutError")), 502],
  ["SVG", () => new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } }), 502],
  ["HTML", () => new Response("<p>", { headers: { "Content-Type": "text/html" } }), 502],
  ["no type", () => new Response(new Uint8Array(4)), 502],
  ["an empty body", () => jpeg(""), 502],
  ["a declared oversize", () => jpeg("x", { "Content-Length": String(coverByteLimit + 1) }), 502],
  ["a streamed oversize", () => jpeg(new Uint8Array(coverByteLimit + 1)), 502],
  ["a missing image", () => new Response(null, { status: 404 }), 404],
])("never archives %s", async (_, respond, status) => {
  const response = await get(image(small), upstream(respond).source);
  expect(response.status).toBe(status);
  expect(response.headers.get("Cache-Control")).toBe(
    status === 404 ? "public, max-age=3600" : "no-store",
  );
  expect(await keys()).toEqual([]);
});

it.each([
  ["an unknown id", () => new Response(null, { status: 404 }), 404],
  ["a foreign thumbnail", () => embed("https://evil.example/a.jpg"), 404],
  ["a rate limit", () => new Response(null, { status: 429 }), 502],
  ["a timeout", () => Promise.reject(new Error("slow")), 502],
  ["a bad payload", () => Response.json({}), 502],
])("does not remember %s", async (_, respond, status) => {
  const provider = upstream(respond);
  expect((await get(`spotify/album/${id}`, provider.source)).status).toBe(status);
  expect((await get(`spotify/album/${id}`, provider.source)).status).toBe(status);
  expect(provider.calls).toHaveLength(2);
  expect(await keys()).toEqual([]);
});

it("still serves when the archive fails or is not bound", async () => {
  const broken: CoverBucket = {
    head: async () => {
      throw new Error("R2 head");
    },
    get: async () => {
      throw new Error("R2 read");
    },
    put: async () => {
      throw new Error("R2 write");
    },
  };
  for (const archive of [broken, undefined]) {
    const response = await covers(request(`spotify/album/${id}`), archive, upstream().source);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("jpeg-bytes");
  }
});

it("serves cache hits without touching the bucket or upstream", async () => {
  const entries = new Map<string, Response>();
  vi.stubGlobal("caches", {
    open: async () => ({
      match: async (key: Request) => entries.get(key.url)?.clone(),
      put: async (key: Request, response: Response) => {
        entries.set(key.url, response);
      },
    }),
  });
  const provider = upstream();
  const saving: Array<Promise<unknown>> = [];
  const ctx = { waitUntil: (task: Promise<unknown>) => saving.push(task) };
  await covers(request(image(small)), bucket, provider.source, ctx);
  await Promise.all(saving);
  const hit = await covers(request(image(small, "300")), undefined, provider.source);
  expect(await hit.text()).toBe("jpeg-bytes");
  expect(provider.calls).toEqual([small]);
});

it("is routed by the Worker without a bucket", async () => {
  vi.stubGlobal("fetch", async () => jpeg());
  const response = await worker.fetch(request(image(apple)), {
    CURRENT: { get: async () => null, put: async () => {} },
    ASSETS: {
      fetch: async () => {
        throw new Error("No asset fallback");
      },
    },
  });
  expect(response.status).toBe(200);
});

const webp = (src: string, width: string) =>
  `image?${new URLSearchParams({ src, size: width, format: "webp" })}`;

function resizer(fail = false) {
  const widths: Array<number> = [];
  return {
    widths,
    images: {
      input: (stream: ReadableStream<Uint8Array>) => ({
        transform: ({ width }: { readonly width: number }) => ({
          output: async () => {
            widths.push(width);
            await new Response(stream).arrayBuffer();
            if (fail) {
              throw new Error("Quota reached");
            }
            return { response: () => new Response(`webp-${width}`) };
          },
        }),
      }),
    },
  };
}

it("answers with the original while it makes a small WebP once", async () => {
  const provider = upstream();
  const { images, widths } = resizer();
  const source = { ...provider.source, images };
  const waiting = await get(webp(large, "120"), source);
  expect(await waiting.text()).toBe("jpeg-bytes");
  expect(waiting.headers.get("Cache-Control")).toBe("public, max-age=60");
  const first = await get(webp(small, "120"), source);
  expect(await first.text()).toBe("webp-120");
  expect(first.headers.get("Content-Type")).toBe("image/webp");
  expect(first.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  expect(first.headers.get("ETag")).toMatch(/^"[a-f0-9]{64}-120"$/);
  await get(webp(small, "640"), source);
  expect(await (await get(webp(small, "640"), source)).text()).toBe("webp-640");
  expect(widths).toEqual([120, 640]);
  expect(provider.calls).toEqual([small, large]);
  const saved = await keys();
  expect(saved).toHaveLength(4);
  expect(saved.filter((key) => key.endsWith(".webp"))).toEqual([
    expect.stringMatching(/\/(?:120|640)\.webp$/),
    expect.stringMatching(/\/(?:120|640)\.webp$/),
  ]);
});

it.each([
  ["resizing fails", resizer(true).images],
  ["resizing is not set up", undefined],
])("keeps serving the original when %s", async (_, images) => {
  const response = await get(webp(small, "120"), { ...upstream().source, images });
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("jpeg-bytes");
  expect(response.headers.get("Content-Type")).toBe("image/jpeg");
  expect(response.headers.get("Cache-Control")).toBe("public, max-age=60");
  expect(await keys()).toHaveLength(1);
});

it.each([
  image(small, "120"),
  webp(small, "300"),
  webp(small, "121"),
  `${image(small, "640")}&format=avif`,
  `${webp(small, "120")}&format=webp`,
])("refuses the unknown size or format in %s", async (path) => {
  const provider = upstream();
  expect((await get(path, provider.source)).status).toBe(400);
  expect(provider.calls).toEqual([]);
});
