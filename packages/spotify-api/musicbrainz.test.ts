import { expect, it } from "vitest";
import { Effect } from "effect";
import { mkdtemp, rm } from "node:fs/promises";
import { musicBrainzClient } from "./musicbrainz";
import { tmpdir } from "node:os";
import { join } from "node:path";

const id = "f22942a1-6f70-4f48-866e-238cb2308fbd";
it("looks up recording codes directly without using the unavailable search endpoint", async () => {
  const directory = await mkdtemp(join(tmpdir(), "musicbrainz-"));
  try {
    const urls: Array<string> = [];
    const client = musicBrainzClient(directory, {
      now: () => 0,
      wait: async () => {},
      request: async (url) => {
        urls.push(url.href);
        return Response.json({
          isrc: "DEG932601061",
          recordings: [
            {
              id,
              title: "Guardians of Memory",
              "artist-credit": [{ artist: { id, name: "Laurence Pike" } }],
            },
          ],
        });
      },
    });
    const result = await Effect.runPromise(client.isrc("DEG932601061"));
    expect(result?.recordings[0]?.["artist-credit"]?.[0]?.artist.name).toBe("Laurence Pike");
    expect(urls[0]).toContain("/isrc/DEG932601061");
    expect(urls[0]).not.toContain("query=");
  } finally {
    await rm(directory, { recursive: true });
  }
});
it("retains sourced Wikidata genres when a MusicBrainz cross-reference is absent", async () => {
  const directory = await mkdtemp(join(tmpdir(), "musicbrainz-"));
  try {
    const client = musicBrainzClient(directory, {
      now: () => 0,
      wait: async () => {},
      request: async () =>
        Response.json({
          results: {
            bindings: [
              {
                key: { value: "example" },
                entity: { value: "http://www.wikidata.org/entity/Q1" },
                genreName: { value: "ambient" },
              },
            ],
          },
        }),
    });
    const result = await Effect.runPromise(client.ids(["example"], "artist"));
    expect(result[0]?.genreName?.value).toBe("ambient");
    expect(result[0]?.mbid).toBeUndefined();
  } finally {
    await rm(directory, { recursive: true });
  }
});
it("caches successful decoded artist lookups and identifies itself", async () => {
  const directory = await mkdtemp(join(tmpdir(), "musicbrainz-"));
  try {
    const requests: Array<{ url: URL; headers: Headers }> = [];
    const client = musicBrainzClient(directory, {
      wait: async () => {},
      now: () => 0,
      request: async (url, init) => {
        requests.push({ url, headers: new Headers(init.headers) });
        return Response.json({ id, name: "Aphex Twin", genres: [{ name: "ambient", count: 25 }] });
      },
    });
    expect((await Effect.runPromise(client.artist(id)))?.name).toBe("Aphex Twin");
    expect((await Effect.runPromise(client.artist(id)))?.genres?.[0]?.count).toBe(25);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.headers.get("User-Agent")).toContain("https://music.guidefari.com");
  } finally {
    await rm(directory, { recursive: true });
  }
});
it("bounds transient retries and does not cache provider failure as no genres", async () => {
  const directory = await mkdtemp(join(tmpdir(), "musicbrainz-"));
  try {
    let requests = 0;
    const waits: Array<number> = [];
    const client = musicBrainzClient(directory, {
      now: () => 0,
      wait: async (value) => {
        waits.push(value);
      },
      request: async () => {
        requests++;
        if (requests <= 4) {
          return Response.json(
            { error: "busy" },
            { status: 503, headers: { "Retry-After": "999999" } },
          );
        }
        return Response.json({ id, name: "Aphex Twin", genres: [] });
      },
    });
    const result = await Effect.runPromise(Effect.result(client.artist(id)));
    expect(result._tag).toBe("Failure");
    expect(requests).toBe(4);
    expect(Math.max(...waits)).toBeLessThanOrEqual(30_000);
    expect((await Effect.runPromise(client.artist(id)))?.name).toBe("Aphex Twin");
    expect(requests).toBe(5);
  } finally {
    await rm(directory, { recursive: true });
  }
});
it("retains missing identities separately from malformed provider responses", async () => {
  const directory = await mkdtemp(join(tmpdir(), "musicbrainz-"));
  try {
    let requests = 0;
    const client = musicBrainzClient(directory, {
      now: () => 0,
      wait: async () => {},
      request: async () => {
        requests++;
        return requests === 1
          ? Response.json({ error: "not found" }, { status: 404 })
          : Response.json({ name: "missing id" });
      },
    });
    expect(await Effect.runPromise(client.artist(id))).toBeNull();
    expect((await Effect.runPromise(Effect.result(client.artist(id))))._tag).toBe("Failure");
  } finally {
    await rm(directory, { recursive: true });
  }
});
