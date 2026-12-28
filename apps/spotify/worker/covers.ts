import { Effect, Option, Schema } from "effect";
import { isCoverSource } from "../shared/cover-source";
import { coverWidths } from "../shared/cover-widths";
import { lookupArtwork } from "./artwork";
import type { ArtworkArchive, ArtworkLookup, ArtworkResult } from "./artwork";

interface CoverObject {
  readonly httpMetadata?: { readonly contentType?: string } | undefined;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface CoverBucket {
  head(key: string): Promise<object | null>;
  get(key: string): Promise<CoverObject | null>;
  put(
    key: string,
    value: string | ArrayBuffer,
    options: {
      readonly httpMetadata: { readonly contentType: string };
      readonly customMetadata?: Record<string, string>;
    },
  ): Promise<object | null>;
}

export interface CoverImages {
  input(stream: ReadableStream<Uint8Array>): {
    transform(options: { readonly width: number; readonly fit: "scale-down" }): {
      output(options: {
        readonly format: "image/webp";
        readonly quality: number;
      }): Promise<{ response(): Response }>;
    };
  };
}

export interface CoverUpstream {
  readonly images?: CoverImages | undefined;
  readonly fetch: (
    input: string,
    init: {
      readonly signal: AbortSignal;
      readonly redirect?: "manual";
      readonly headers?: Record<string, string>;
      readonly cf?: object;
    },
  ) => Promise<Response>;
  readonly timeoutMs?: number;
  readonly defer?: ((task: Promise<void>) => void) | undefined;
}

export const coverByteLimit = 5 * 1024 * 1024;
const timeoutMs = 8000;
const sourceLimit = 1024;
const types = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);
const variants = { "300": "00001e02", "640": "0000b273" };
const variantPattern =
  /^(https:\/\/(?:i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)\/image\/ab67616d)(?:00001e02|0000b273|00004851)([0-9a-f]{24})$/;
const spotifyImage =
  /^https:\/\/(?:i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)\/image\/([0-9a-f]{40})$/;
const resourcePattern = /^\/api\/covers\/spotify\/(album|track)\/([^/]*)$/;
const spotifyId = /^[a-zA-Z0-9]{22}$/;
const Size = Schema.Literals(["300", "640"]);
const parseSize = Schema.decodeUnknownOption(Size);
const Width = Schema.Literals(coverWidths);
const parseWidth = Schema.decodeUnknownOption(Width);
const webpQuality = 78;
const Mapping = Schema.fromJsonString(
  Schema.Struct({ source: Schema.String, resolvedAt: Schema.Int }),
);
const parseMapping = Schema.decodeUnknownOption(Mapping);

type Subject =
  | { readonly kind: "image"; readonly source: string }
  | { readonly kind: "album" | "track"; readonly id: string };

export type CoverTarget = Subject & {
  readonly size: typeof Size.Type;
  readonly width: typeof Width.Type | null;
};

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'",
};

function empty(status: number, cacheControl = "no-store", extra: Record<string, string> = {}) {
  return new Response(null, {
    status,
    headers: { ...securityHeaders, "Cache-Control": cacheControl, ...extra },
  });
}

const missing = () => empty(404, "public, max-age=3600");
const failed = () => empty(502);
const warn = (message: string) => Effect.runPromise(Effect.logWarning(message));

const sourceSizeFor = (width: Option.Option<typeof Width.Type>) =>
  Option.map(width, (value) => (Number(value) <= 240 ? ("300" as const) : ("640" as const)));

function parseTarget(url: URL): CoverTarget | number {
  const resource = resourcePattern.exec(url.pathname);
  if (!resource && url.pathname !== "/api/covers/image") {
    return 404;
  }
  const params = url.searchParams;
  const allowed = resource ? ["size", "format"] : ["src", "size", "format"];
  const format = params.get("format");
  const width = format === null ? Option.none() : parseWidth(params.get("size"));
  const size = format === null ? parseSize(params.get("size") ?? "300") : sourceSizeFor(width);
  if (
    Option.isNone(size) ||
    (format !== null && (format !== "webp" || Option.isNone(width))) ||
    [...params.keys()].some((key) => !allowed.includes(key) || params.getAll(key).length !== 1)
  ) {
    return 400;
  }
  const wanted = { size: size.value, width: Option.getOrNull(width) };
  if (!resource) {
    const source = params.get("src") ?? "";
    return source.length <= sourceLimit && isCoverSource(source)
      ? { kind: "image", source, ...wanted }
      : 400;
  }
  const [, kind, id = ""] = resource;
  if (!spotifyId.test(id)) {
    return 400;
  }
  return { kind: kind === "album" ? "album" : "track", id, ...wanted };
}

const identityOf = (source: string) => source.replace(spotifyImage, "spotify:image:$1");

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readObject(bucket: CoverBucket | undefined, key: string) {
  try {
    return (await bucket?.get(key)) ?? null;
  } catch {
    await warn("Cover archive could not be read");
    return null;
  }
}

async function savedSource(bucket: CoverBucket | undefined, key: string) {
  const saved = await readObject(bucket, key);
  const mapping = saved ? parseMapping(await saved.text()) : Option.none();
  return Option.isSome(mapping) && isCoverSource(mapping.value.source)
    ? mapping.value.source
    : null;
}

async function saveSource(bucket: CoverBucket, key: string, source: string) {
  try {
    await bucket.put(key, JSON.stringify({ source, resolvedAt: Date.now() }), {
      httpMetadata: { contentType: "application/json" },
    });
  } catch {
    await warn("Cover mapping was not archived");
  }
}

const mappingKey = (kind: string, id: string) => `spotify/${kind}/${id}.json`;
const spotifyUri = /^spotify:(album|track):([a-zA-Z0-9]{22})$/;

const keyOf = (uri: string) => {
  const [, kind, id] = spotifyUri.exec(uri) ?? [];
  return kind && id ? mappingKey(kind, id) : null;
};

export function artworkArchive(
  bucket: CoverBucket | undefined,
  defer: (task: Promise<void>) => void,
): ArtworkArchive | undefined {
  if (!bucket) {
    return undefined;
  }
  return {
    read: async (uri) => {
      const key = keyOf(uri);
      return key ? savedSource(bucket, key) : null;
    },
    save: (uri, image) => {
      const key = keyOf(uri);
      if (key) {
        defer(saveSource(bucket, key, image));
      }
    },
  };
}

async function findSource(
  target: Exclude<Subject, { kind: "image" }>,
  bucket: CoverBucket | undefined,
  upstream: CoverUpstream,
): Promise<ArtworkResult> {
  const key = mappingKey(target.kind, target.id);
  const saved = await savedSource(bucket, key);
  if (saved) {
    return { status: "found", image: saved };
  }
  const lookup: ArtworkLookup["fetch"] = (input, init) => upstream.fetch(input, init);
  const result = await lookupArtwork(
    `spotify:${target.kind}:${target.id}`,
    lookup,
    AbortSignal.timeout(upstream.timeoutMs ?? timeoutMs),
  );
  if (result.status === "found" && bucket) {
    await saveSource(bucket, key, result.image);
  }
  return result;
}

async function readCapped(response: Response) {
  if (Number(response.headers.get("Content-Length")) > coverByteLimit || !response.body) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const chunks: Array<Uint8Array> = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > coverByteLimit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  if (size === 0) {
    return null;
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

async function fetchImage(source: string, upstream: CoverUpstream) {
  try {
    const response = await upstream.fetch(source, {
      redirect: "manual",
      // Wikimedia refuses image requests that do not identify the client.
      headers: { "User-Agent": "GuidefariListeningRoom/0.2.0 (https://music.guidefari.com)" },
      signal: AbortSignal.timeout(upstream.timeoutMs ?? timeoutMs),
    });
    const contentType = response.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase();
    if (response.status !== 200 || !contentType || !types.has(contentType)) {
      await response.body?.cancel();
      return response.status === 404 || response.status === 410 ? missing() : failed();
    }
    const bytes = await readCapped(response);
    return bytes ? { bytes, contentType } : failed();
  } catch {
    return failed();
  }
}

const sizedSource = (source: string, size: typeof Size.Type) =>
  source.replace(variantPattern, `$1${variants[size]}$2`);

export async function archiveCover(
  target: Subject,
  bucket: CoverBucket,
  upstream: CoverUpstream,
): Promise<"kept" | "stored" | "missing" | "failed"> {
  const found =
    target.kind === "image"
      ? ({ status: "found", image: target.source } as const)
      : await findSource(target, bucket, upstream);
  if (found.status !== "found") {
    return found.status;
  }
  let result: "kept" | "stored" = "kept";
  for (const size of ["300", "640"] as const) {
    const final = sizedSource(found.image, size);
    if (await bucket.head(`images/${await digest(identityOf(final))}`)) {
      continue;
    }
    const response = await load(
      { kind: "image", source: final, size, width: null },
      bucket,
      upstream,
    );
    await response.body?.cancel();
    if (response.status !== 200) {
      return response.status === 404 ? "missing" : "failed";
    }
    result = "stored";
  }
  return result;
}

async function original(
  source: string,
  hash: string,
  bucket: CoverBucket | undefined,
  upstream: CoverUpstream,
) {
  const key = `images/${hash}`;
  const stored = await readObject(bucket, key);
  const storedType = stored?.httpMetadata?.contentType;
  if (stored && storedType) {
    return { bytes: await stored.arrayBuffer(), contentType: storedType };
  }
  const image = await fetchImage(source, upstream);
  if ("contentType" in image && bucket) {
    try {
      await bucket.put(key, image.bytes, {
        httpMetadata: { contentType: image.contentType },
        customMetadata: { source, archivedAt: new Date().toISOString() },
      });
    } catch {
      await warn("Cover image was not archived");
    }
  }
  return image;
}

async function shrink(bytes: ArrayBuffer, width: number, images: CoverImages | undefined) {
  const { body } = new Response(bytes);
  if (!images || !body) {
    return null;
  }
  try {
    const result = await images
      .input(body)
      .transform({ width, fit: "scale-down" })
      .output({ format: "image/webp", quality: webpQuality });
    const small = await result.response().arrayBuffer();
    return small.byteLength > 0 ? small : null;
  } catch {
    await warn("Cover could not be resized");
    return null;
  }
}

async function load(target: CoverTarget, bucket: CoverBucket | undefined, upstream: CoverUpstream) {
  let source: string;
  if (target.kind === "image") {
    source = target.source;
  } else {
    const found = await findSource(target, bucket, upstream);
    if (found.status !== "found") {
      return found.status === "missing" ? missing() : failed();
    }
    source = found.image;
  }
  const { width } = target;
  const final = sizedSource(source, target.size);
  const hash = await digest(identityOf(final));
  const lasting =
    target.kind === "image" ? "public, max-age=31536000, immutable" : "public, max-age=2592000";
  const respond = (bytes: ArrayBuffer, contentType: string, tag = hash, cacheControl = lasting) =>
    new Response(bytes, {
      headers: {
        ...securityHeaders,
        "Cache-Control": cacheControl,
        "Content-Type": contentType,
        ETag: `"${tag}"`,
      },
    });
  if (width === null) {
    const image = await original(final, hash, bucket, upstream);
    return "contentType" in image ? respond(image.bytes, image.contentType) : image;
  }
  const smallKey = `images/${hash}/${width}.webp`;
  const stored = await readObject(bucket, smallKey);
  if (stored) {
    return respond(await stored.arrayBuffer(), "image/webp", `${hash}-${width}`);
  }
  const image = await original(final, hash, bucket, upstream);
  if (!("contentType" in image)) {
    return image;
  }
  const saveSmall = async () => {
    const small = await shrink(image.bytes, Number(width), upstream.images);
    if (!small) {
      return;
    }
    try {
      await bucket?.put(smallKey, small, { httpMetadata: { contentType: "image/webp" } });
    } catch {
      await warn("Small cover was not archived");
    }
  };
  if (bucket && upstream.images) {
    if (upstream.defer) {
      upstream.defer(saveSmall());
    } else {
      await saveSmall();
    }
  }
  return respond(image.bytes, image.contentType, hash, "public, max-age=60");
}

async function openCache() {
  try {
    return typeof caches === "undefined" ? null : await caches.open("covers");
  } catch {
    return null;
  }
}

function deliver(request: Request, response: Response) {
  const etag = response.headers.get("ETag");
  const matches = request.headers
    .get("If-None-Match")
    ?.split(",")
    .map((value) => value.trim().replace(/^W\//, ""));
  if (etag && matches?.includes(etag)) {
    const headers = new Headers(response.headers);
    headers.delete("Content-Type");
    headers.delete("Content-Length");
    return new Response(null, { status: 304, headers });
  }
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function covers(
  request: Request,
  bucket: CoverBucket | undefined,
  upstream: CoverUpstream,
  ctx?: { waitUntil(task: Promise<unknown>): void },
) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return empty(405, "no-store", { Allow: "GET, HEAD" });
  }
  const url = new URL(request.url);
  const target = parseTarget(url);
  if (typeof target === "number") {
    return empty(target);
  }
  const identity = new URLSearchParams(
    target.width === null ? { size: target.size } : { size: target.width, format: "webp" },
  );
  if (target.kind === "image") {
    identity.set("src", target.source);
  }
  const cacheKey = new Request(`${url.origin}${url.pathname}?${identity}`);
  const cache = await openCache();
  const hit = await cache?.match(cacheKey).catch(() => undefined);
  if (hit) {
    return deliver(request, hit);
  }
  const response = await load(target, bucket, upstream);
  if (cache && (response.status === 200 || response.status === 404)) {
    const saving = cache.put(cacheKey, response.clone()).catch(() => warn("Cover was not cached"));
    if (ctx) {
      ctx.waitUntil(saving);
    } else {
      await saving;
    }
  }
  return deliver(request, response);
}
