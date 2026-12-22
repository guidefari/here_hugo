import { Deferred, Effect, Fiber } from "effect";
import { expect, it } from "vitest";
import { ArtistTarget, LibraryArtistPage } from "../shared/library-artist";
import { readArtist } from "./artist-client";

const id = "0123456789ABCDEFGHIJKL";
const target = ArtistTarget.make({ service: "spotify", id });
const page = LibraryArtistPage.make({
  ...target,
  name: "Earth, Wind & Fire",
  url: `https://open.spotify.com/artist/${id}`,
  totalSongs: 1,
  albums: [],
  collaborators: [],
  items: [],
  revision: "0".repeat(64),
  offset: 0,
  nextOffset: null,
});

it("reads only the local artist endpoint with revision paging and parses its public response", async () => {
  const result = await Effect.runPromise(
    readArtist(target, 0, async (input, options) => {
      expect(String(input)).toBe(`/api/listening/library/artist?service=spotify&id=${id}&offset=0`);
      expect(options?.cache).toBe("no-store");
      expect(options?.signal).toBeInstanceOf(AbortSignal);
      return Response.json(page);
    }),
  );
  expect(result).toEqual({ status: "ready", page });
  await Effect.runPromise(
    readArtist(
      target,
      20,
      async (input) => {
        expect(String(input)).toBe(
          `/api/listening/library/artist?service=spotify&id=${id}&offset=20&revision=${page.revision}`,
        );
        return Response.json({ ...page, offset: 20 });
      },
      page.revision,
    ),
  );
});

it("distinguishes unavailable, unready and changed library states from transport/status/decoding failures", async () => {
  for (const { status, result } of [
    { status: 400, result: "unavailable" },
    { status: 404, result: "unavailable" },
    { status: 503, result: "syncing" },
    { status: 409, result: "changed" },
  ]) {
    expect(
      await Effect.runPromise(readArtist(target, 0, async () => new Response(null, { status }))),
    ).toEqual({ status: result });
  }
  const status = await Effect.runPromise(
    Effect.flip(readArtist(target, 0, async () => new Response(null, { status: 500 }))),
  );
  expect(status._tag).toBe("ArtistStatusFailed");
  const transport = await Effect.runPromise(
    Effect.flip(
      readArtist(target, 0, async () => {
        throw Error("offline");
      }),
    ),
  );
  expect(transport._tag).toBe("ArtistTransportFailed");
  const decoding = await Effect.runPromise(
    Effect.flip(readArtist(target, 0, async () => Response.json({}))),
  );
  expect(decoding._tag).toBe("SchemaError");
});

it("rejects successful payloads for a different artist, URL, offset, revision or pagination interval", async () => {
  for (const changed of [
    { ...page, id: "a".repeat(22) },
    { ...page, url: `https://open.spotify.com/artist/${"a".repeat(22)}` },
    { ...page, offset: 20 },
    { ...page, revision: "1".repeat(64) },
    { ...page, nextOffset: 1 },
  ]) {
    const result = await Effect.runPromise(
      Effect.flip(readArtist(target, 0, async () => Response.json(changed), page.revision)),
    );
    expect(result._tag).toBe("ArtistPageMismatch");
  }
});

it("aborts its owned request when the artist command is interrupted", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const started = yield* Deferred.make<void>();
        let aborted = false;
        const fiber = yield* Effect.forkChild(
          readArtist(target, 0, async (_input, options) => {
            return await new Promise<Response>((_resolve, reject) => {
              options?.signal?.addEventListener(
                "abort",
                () => {
                  aborted = true;
                  reject(Error("aborted"));
                },
                { once: true },
              );
              Effect.runSync(Deferred.succeed(started, undefined));
            });
          }),
        );
        yield* Deferred.await(started);
        yield* Fiber.interrupt(fiber);
        expect(aborted).toBe(true);
      }),
    ),
  );
});
