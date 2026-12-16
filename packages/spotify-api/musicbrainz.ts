import { Effect, Option, Schema } from "effect";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

const Tag = Schema.Struct({ name: Schema.NonEmptyString, count: Schema.Number });
export const Artist = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  aliases: Schema.optionalKey(Schema.Array(Schema.Struct({ name: Schema.String }))),
  genres: Schema.optionalKey(Schema.Array(Tag)),
  tags: Schema.optionalKey(Schema.Array(Tag)),
});
export const ReleaseGroup = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  genres: Schema.optionalKey(Schema.Array(Tag)),
  tags: Schema.optionalKey(Schema.Array(Tag)),
});
const Binding = Schema.Struct({
  key: Schema.Struct({ value: Schema.String }),
  mbid: Schema.Struct({ value: Schema.String }),
  entity: Schema.Struct({ value: Schema.String }),
  genreName: Schema.optionalKey(Schema.Struct({ value: Schema.String })),
});
const Ids = Schema.Struct({ results: Schema.Struct({ bindings: Schema.Array(Binding) }) });
export type IdentifierBinding = typeof Binding.Type;
const Result = Schema.Struct({ status: Schema.Number, body: Schema.Unknown });
const agent = "GuidefariListeningRoom/0.2.0 (https://music.guidefari.com)";
export class MetadataFailure extends Schema.TaggedError<MetadataFailure>()("MetadataFailure", {
  operation: Schema.Literals(["ids", "artist", "release-group"]),
}) {}
interface ClientOptions {
  readonly cachedOnly?: boolean;
  readonly request?: (url: URL, init: RequestInit) => Promise<Response>;
  readonly wait?: (milliseconds: number) => Promise<void>;
  readonly now?: () => number;
}

export function musicBrainzClient(directory: string, options: ClientOptions = {}) {
  let nextRequest = 0;
  const wait = options.wait ?? ((ms: number) => Bun.sleep(ms));
  const now = options.now ?? Date.now;
  const request = options.request ?? ((url: URL, init: RequestInit) => fetch(url, init));
  async function get(url: URL, cacheKey: string) {
    const path = join(directory, `${cacheKey}.json`);
    if (await Bun.file(path).exists()) {
      return Schema.decodeUnknownSync(Result)(await Bun.file(path).json());
    }
    if (options.cachedOnly) {
      throw new Error("Metadata request is not cached");
    }
    await mkdir(directory, { recursive: true, mode: 0o700 });
    for (let attempt = 0; attempt < 4; attempt++) {
      await wait(Math.max(0, nextRequest - now()));
      nextRequest = now() + 1250;
      let response: Response;
      try {
        response = await request(url, {
          headers: { "User-Agent": agent, Accept: "application/json" },
          signal: AbortSignal.timeout(20_000),
        });
      } catch {
        if (attempt === 3) {
          throw new Error("MusicBrainz network unavailable");
        }
        await wait(1500 * 2 ** attempt);
        continue;
      }
      if (response.status === 429 || response.status >= 500) {
        const after = Number(response.headers.get("Retry-After"));
        if (attempt === 3) {
          throw new Error(`MusicBrainz temporarily unavailable (${response.status})`);
        }
        await wait(
          Math.min(
            30_000,
            Math.max(Number.isFinite(after) ? after * 1000 : 0, 1500 * 2 ** attempt),
          ),
        );
        continue;
      }
      if (!response.ok && response.status !== 404) {
        throw new Error(`Metadata request rejected (${response.status})`);
      }
      const body: unknown = await response.json();
      const result = { status: response.status, body };
      if (response.ok) {
        await writeFile(`${path}.next`, JSON.stringify(result), { mode: 0o600 });
        await rename(`${path}.next`, path);
      }
      return result;
    }
    throw new Error("MusicBrainz retry limit reached");
  }
  return {
    cachedIds: () =>
      Effect.tryPromise({
        try: async () => {
          const bindings: Array<typeof Binding.Type> = [];
          for await (const name of new Bun.Glob("ids-*.json").scan(directory)) {
            const cached = Schema.decodeUnknownSync(Result)(
              await Bun.file(join(directory, name)).json(),
            );
            const decoded = Schema.decodeUnknownOption(Ids)(cached.body);
            if (cached.status === 200 && Option.isSome(decoded)) {
              bindings.push(...decoded.value.results.bindings);
            }
          }
          return bindings;
        },
        catch: () => new MetadataFailure({ operation: "ids" }),
      }),
    ids: (keys: ReadonlyArray<string>, kind: "artist" | "album" | "name") =>
      Effect.tryPromise({
        try: async () => {
          const values = keys.map((key) => JSON.stringify(key)).join(" ");
          let pattern: string;
          if (kind === "name") {
            pattern = `VALUES ?key { ${keys.map((k) => `${JSON.stringify(k)}@en`).join(" ")} } ?entity (rdfs:label|skos:altLabel) ?key; wdt:P434 ?mbid.`;
          } else {
            const property = kind === "artist" ? "P1902" : "P2205";
            const target = kind === "artist" ? "P434" : "P436";
            pattern = `VALUES ?key { ${values} } ?entity wdt:${property} ?key; wdt:${target} ?mbid.`;
          }
          const url = new URL("https://query.wikidata.org/sparql");
          url.search = new URLSearchParams({
            query: `SELECT DISTINCT ?key ?mbid ?entity ?genreName WHERE { ${pattern} OPTIONAL { ?entity wdt:P136 ?genre. ?genre rdfs:label ?genreName. FILTER(LANG(?genreName)="en") } }`,
            format: "json",
          }).toString();
          const digest = new Bun.CryptoHasher("sha256").update(url.href).digest("hex");
          const result = await get(url, `ids-${digest}`);
          if (result.status !== 200) {
            throw new Error("Music identifier resolution unavailable");
          }
          return Schema.decodeUnknownSync(Ids)(result.body).results.bindings;
        },
        catch: () => new MetadataFailure({ operation: "ids" }),
      }),
    artist: (id: string) =>
      Effect.tryPromise({
        try: async () => {
          if (!/^[a-f0-9-]{36}$/.test(id)) {
            throw new Error("Invalid MusicBrainz identifier");
          }
          const url = new URL(`https://musicbrainz.org/ws/2/artist/${id}`);
          url.search = new URLSearchParams({ inc: "genres tags aliases", fmt: "json" }).toString();
          const result = await get(url, `artist-${id}`);
          return result.status === 404 ? null : Schema.decodeUnknownSync(Artist)(result.body);
        },
        catch: () => new MetadataFailure({ operation: "artist" }),
      }),
    releaseGroup: (id: string) =>
      Effect.tryPromise({
        try: async () => {
          if (!/^[a-f0-9-]{36}$/.test(id)) {
            throw new Error("Invalid MusicBrainz identifier");
          }
          const url = new URL(`https://musicbrainz.org/ws/2/release-group/${id}`);
          url.search = new URLSearchParams({ inc: "genres tags", fmt: "json" }).toString();
          const result = await get(url, `group-${id}`);
          return result.status === 404 ? null : Schema.decodeUnknownSync(ReleaseGroup)(result.body);
        },
        catch: () => new MetadataFailure({ operation: "release-group" }),
      }),
  };
}
