import { expect, it } from "vitest";
import { Schema } from "effect";
import worker from "./index";
import { libraryArtist } from "./library-artist";
import { libraryAlbum } from "./library-album";
import { LibraryArtistPage } from "../shared/library-artist";
import { LibraryAlbumPage } from "../shared/library-album";
import { artistCreditsKey } from "../../../packages/spotify-api/artist-credits";
import { visibleListening } from "../../../packages/spotify-api/listening";
import type { LikedTrack } from "../../../packages/spotify-api/liked-metadata";

const id = (n: number) => String(n).padStart(22, "0");
const primary = { id: id(80), name: "Artist, With Comma" };
const collaborator = { id: id(81), name: "Collaborator" };
const homonym = { id: id(82), name: primary.name };
const track = (n: number, artist = primary.name, albumId: string | null = id(90)) => ({
  trackId: id(n),
  title: `Song ${n}`,
  artist,
  album: "Same album name",
  albumId,
  savedAt: 1000 - n,
  durationMs: 100_000,
  isrc: "PRIVATE_ISRC",
  accountId: "PRIVATE_ACCOUNT",
});
const parsePage = Schema.decodeUnknownSync(LibraryArtistPage);
const request = (query = `service=spotify&id=${primary.id}`, method = "GET") =>
  new Request(`https://music.test/api/listening/library/artist?${query}`, { method });

function cache(
  tracks: ReadonlyArray<LikedTrack> = [track(0)],
  credits: unknown = { [id(0)]: [primary] },
  hidden = visibleListening,
) {
  const values = new Map([
    ["spotify:likes:v1", JSON.stringify({ checked: 2, completed: 1, tracks })],
    [artistCreditsKey, JSON.stringify({ version: 1, capturedAt: 123, tracks: credits })],
    ["listening:hidden", JSON.stringify(hidden)],
  ]);
  const reads: Array<string> = [];
  return {
    values,
    reads,
    get: async (key: string) => {
      reads.push(key);
      return values.get(key) ?? null;
    },
    put: async () => {
      throw new Error("Artist pages must not write");
    },
  };
}

it("routes exact confirmed IDs with comma names, collaborations and distinct same-name album editions", async () => {
  const duet = `${primary.name}, ${collaborator.name}`;
  const current = cache(
    [track(3, homonym.name), track(2, duet, id(91)), track(1), track(0, duet)],
    {
      [id(0)]: [primary, collaborator],
      [id(1)]: [primary],
      [id(2)]: [primary, collaborator],
      [id(3)]: [homonym],
    },
  );
  const response = await worker.fetch(request(), {
    CURRENT: current,
    ASSETS: {
      fetch: async () => {
        throw new Error("No asset fallback");
      },
    },
  });
  expect(response.status).toBe(200);
  const page = parsePage(await response.json());
  expect(page).toMatchObject({
    service: "spotify",
    id: primary.id,
    name: primary.name,
    url: `https://open.spotify.com/artist/${primary.id}`,
    totalSongs: 3,
    offset: 0,
    nextOffset: null,
    albums: [
      { ref: { service: "spotify", id: id(90) }, title: "Same album name", savedSongs: 2 },
      { ref: { service: "spotify", id: id(91) }, title: "Same album name", savedSongs: 1 },
    ],
    collaborators: [{ ref: { service: "spotify", ...collaborator }, savedSongs: 2 }],
  });
  expect(page.items.map((item) => item.title)).toEqual(["Song 0", "Song 1", "Song 2"]);
  expect(page.items[0]?.artistRefs).toEqual([
    { service: "spotify", ...primary },
    { service: "spotify", ...collaborator },
  ]);
  expect(current.reads.sort()).toEqual(["listening:hidden", artistCreditsKey, "spotify:likes:v1"]);
  const other = parsePage(
    await (await libraryArtist(request(`service=spotify&id=${homonym.id}`), current)).json(),
  );
  expect(other.totalSongs).toBe(1);
  expect(other.items[0]?.title).toBe("Song 3");
  expect(current.reads.filter((key) => key === artistCreditsKey)).toHaveLength(2);
  expect(JSON.stringify(page)).not.toMatch(
    /PRIVATE|isrc|durationMs|accountId|capturedAt|version|trackId/,
  );
});

it("uses most-recent visible confirmed names without claiming a canonical provider name", async () => {
  const previous = { ...primary, name: "Previous name" };
  const current = cache([track(1, previous.name), track(0)], {
    [id(0)]: [primary],
    [id(1)]: [previous],
  });
  const page = parsePage(await (await libraryArtist(request(), current)).json());
  expect(page.name).toBe(primary.name);
  expect(page.totalSongs).toBe(2);
});

it("does not invent album titles or artist identities when confirmed metadata is missing", async () => {
  const unresolved = await libraryArtist(request(), cache([track(0)], {}));
  expect(unresolved.status).toBe(404);
  expect(await unresolved.text()).toBe("");
  const missingTitle = await libraryArtist(request(), cache([{ ...track(0), album: "" }]));
  expect(missingTitle.status).toBe(503);
  const current = cache(
    [
      { ...track(0), album: "" },
      { ...track(1), album: "Stored visible title" },
    ],
    { [id(0)]: [primary], [id(1)]: [primary] },
  );
  const page = parsePage(await (await libraryArtist(request(), current)).json());
  expect(page.albums).toEqual([
    {
      ref: { service: "spotify", id: id(90) },
      title: "Stored visible title",
      savedSongs: 2,
    },
  ]);
});

it("intersects current visible saves and exact full credit proof before names, groups and counts", async () => {
  const hiddenCredit = { id: id(83), name: "HIDDEN_CREDIT" };
  const staleCredit = { id: id(84), name: "UNLIKED_CREDIT" };
  const tracks = [
    track(0, `${primary.name}, ${collaborator.name}`),
    { ...track(1, `${primary.name}, ${hiddenCredit.name}`), album: "HIDDEN_ALBUM" },
    track(2, "Changed display"),
    track(3, primary.name),
    track(4, `${primary.name}, ${collaborator.name}`, null),
  ];
  const current = cache(
    tracks,
    {
      [id(0)]: [primary, collaborator],
      [id(1)]: [primary, hiddenCredit],
      [id(2)]: [primary],
      [id(99)]: [primary, staleCredit],
    },
    { ...visibleListening, tracks: [`spotify:track:${id(1)}`] },
  );
  const page = parsePage(await (await libraryArtist(request(), current)).json());
  expect(page.totalSongs).toBe(1);
  expect(page.items[0]?.title).toBe("Song 0");
  expect(page.albums).toHaveLength(1);
  expect(page.albums[0]?.savedSongs).toBe(1);
  expect(page.collaborators).toEqual([
    { ref: { service: "spotify", ...collaborator }, savedSongs: 1 },
  ]);
  expect(JSON.stringify(page)).not.toMatch(/HIDDEN|UNLIKED|Changed display|Song 3|Song 4/);
  for (const selected of [hiddenCredit, staleCredit]) {
    const response = await libraryArtist(request(`service=spotify&id=${selected.id}`), current);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  }
});

it.each([
  { ...visibleListening, tracks: [`spotify:track:${id(0)}`] },
  { ...visibleListening, artists: [primary.name] },
  { ...visibleListening, albums: [{ artist: primary.name, album: "Same album name" }] },
])("returns no hidden artist metadata", async (hidden) => {
  const response = await libraryArtist(request(), cache([track(0)], undefined, hidden));
  expect(response.status).toBe(404);
  expect(await response.text()).toBe("");
});

it("never exposes an individually hidden artist inside combined credits", async () => {
  const hiddenCredit = { id: id(83), name: "Hidden Artist" };
  const hiddenHomonym = { id: id(86), name: hiddenCredit.name };
  const combined = `${primary.name}, ${hiddenCredit.name}`;
  const homonymCombined = `${primary.name}, ${hiddenHomonym.name}`;
  const duet = `${primary.name}, ${collaborator.name}`;
  const tracks = [
    track(0, duet),
    track(1, combined, id(91)),
    track(2, homonymCombined, id(92)),
    track(3, hiddenCredit.name, id(93)),
  ];
  const credits = {
    [id(0)]: [primary, collaborator],
    [id(1)]: [primary, hiddenCredit],
    [id(2)]: [primary, hiddenHomonym],
    [id(3)]: [hiddenCredit],
  };
  const hidden = { ...visibleListening, artists: [hiddenCredit.name] };
  const current = cache(tracks, credits, hidden);
  const page = parsePage(await (await libraryArtist(request(), current)).json());
  expect(page.totalSongs).toBe(1);
  expect(page.items.map((item) => item.title)).toEqual(["Song 0"]);
  expect(page.collaborators).toEqual([
    { ref: { service: "spotify", ...collaborator }, savedSongs: 1 },
  ]);
  expect(page.albums.map((album) => album.ref.id)).toEqual([id(90)]);
  expect(JSON.stringify(page)).not.toContain(hiddenCredit.name);
  for (const selected of [hiddenCredit, hiddenHomonym]) {
    const response = await libraryArtist(request(`service=spotify&id=${selected.id}`), current);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  }
  const album = Schema.decodeUnknownSync(LibraryAlbumPage)(
    await (
      await libraryAlbum(
        new Request(`https://music.test/api/listening/library/album?service=spotify&id=${id(91)}`),
        current,
      )
    ).json(),
  );
  expect(album.artistRefs).toBeUndefined();
  expect(album.items[0]?.artistRefs).toBeUndefined();
  expect(album.items[0]?.artist).toBe(combined);
  const visible = cache(tracks, credits);
  const before = parsePage(await (await libraryArtist(request(), visible)).json());
  expect(before.totalSongs).toBe(3);
  expect(before.revision).not.toBe(page.revision);
});

it("sorts collaborators by shared-save count then name and ID, counting each ID once per song", async () => {
  const zed = { id: id(83), name: "Zed" };
  const alpha = { id: id(84), name: "Alpha" };
  const alphaOther = { id: id(85), name: "Alpha" };
  const credits = [primary, zed, alpha, alphaOther];
  const current = cache(
    [track(0, credits.map((credit) => credit.name).join(", ")), track(1, `${primary.name}, Zed`)],
    { [id(0)]: credits, [id(1)]: [primary, zed] },
  );
  const page = parsePage(await (await libraryArtist(request(), current)).json());
  expect(page.collaborators.map((group) => [group.ref.id, group.savedSongs])).toEqual([
    [zed.id, 2],
    [alpha.id, 1],
    [alphaOther.id, 1],
  ]);
});

it.each([20, 21, 43])(
  "pages all %i songs without truncating album or collaborator groups",
  async (count) => {
    const tracks = Array.from({ length: count }, (_, n) =>
      track(n, `${primary.name}, Guest ${n}`, id(100 + n)),
    );
    const credits = Object.fromEntries(
      tracks.map((item, n) => [item.trackId, [primary, { id: id(200 + n), name: `Guest ${n}` }]]),
    );
    const current = cache(tracks, credits);
    const first = parsePage(await (await libraryArtist(request(), current)).json());
    expect(first.items).toHaveLength(20);
    expect(first.albums).toHaveLength(count);
    expect(first.collaborators).toHaveLength(count);
    expect(first.nextOffset).toBe(count === 20 ? null : 20);
    const second = parsePage(
      await (
        await libraryArtist(
          request(`service=spotify&id=${primary.id}&offset=20&revision=${first.revision}`),
          current,
        )
      ).json(),
    );
    expect(second.offset).toBe(20);
    expect(second.items).toHaveLength(Math.min(20, count - 20));
    expect(second.revision).toBe(first.revision);
    expect(second.nextOffset).toBe(count > 40 ? 40 : null);
    const beyond = await libraryArtist(
      request(`service=spotify&id=${primary.id}&offset=${count + 1}&revision=${first.revision}`),
      current,
    );
    expect(beyond.status).toBe(409);
  },
);

it.each(["removal", "hide", "replacement", "credit", "metadata"])(
  "rejects stale continuation after %s without merging snapshots",
  async (change) => {
    const tracks = Array.from({ length: 21 }, (_, n) => track(n));
    const credits = Object.fromEntries(tracks.map((item) => [item.trackId, [primary]]));
    const current = cache(tracks, credits);
    const first = parsePage(await (await libraryArtist(request(), current)).json());
    const changedTracks = [...tracks];
    const changedCredits = { ...credits };
    let hidden = visibleListening;
    switch (change) {
      case "removal":
        changedTracks.splice(0, 2);
        break;
      case "hide":
        hidden = { ...visibleListening, tracks: [`spotify:track:${id(0)}`] };
        break;
      case "replacement":
        changedTracks.splice(0, 1, track(99));
        changedCredits[id(99)] = [primary];
        break;
      case "credit":
        changedCredits[id(20)] = [homonym];
        break;
      case "metadata":
        changedTracks.splice(0, 1, { ...track(0), album: "Changed album title" });
        break;
    }
    const changed = cache(changedTracks, changedCredits, hidden);
    const response = await libraryArtist(
      request(`service=spotify&id=${primary.id}&offset=20&revision=${first.revision}`),
      changed,
    );
    expect(response.status).toBe(409);
    expect(await response.text()).toBe("");
  },
);

it("does not fingerprint private or hidden index metadata and refreshes zero-offset requests explicitly", async () => {
  const current = cache();
  const first = parsePage(await (await libraryArtist(request(), current)).json());
  const changed = cache([{ ...track(0), isrc: "OTHER_PRIVATE", durationMs: 200_000 }], {
    [id(0)]: [primary],
    [id(99)]: [homonym],
  });
  changed.values.set(
    artistCreditsKey,
    JSON.stringify({
      version: 1,
      capturedAt: 987,
      tracks: { [id(0)]: [primary], [id(99)]: [homonym] },
    }),
  );
  const same = parsePage(await (await libraryArtist(request(), changed)).json());
  expect(same.revision).toBe(first.revision);
  const response = await libraryArtist(
    request(`service=spotify&id=${primary.id}&revision=${"0".repeat(64)}`),
    current,
  );
  expect(response.status).toBe(409);
});

it("invalidates same-count pages when a collaborator ID changes without changing the display credit", async () => {
  const duet = `${primary.name}, ${collaborator.name}`;
  const tracks = Array.from({ length: 21 }, (_, n) => track(n, duet));
  const credits = Object.fromEntries(tracks.map((item) => [item.trackId, [primary, collaborator]]));
  const first = parsePage(await (await libraryArtist(request(), cache(tracks, credits))).json());
  const changed = cache(tracks, {
    ...credits,
    [id(20)]: [primary, { ...collaborator, id: id(83) }],
  });
  const refreshed = parsePage(await (await libraryArtist(request(), changed)).json());
  expect(refreshed.totalSongs).toBe(first.totalSongs);
  expect(refreshed.revision).not.toBe(first.revision);
  expect(refreshed.collaborators.map((group) => [group.ref.id, group.savedSongs])).toEqual([
    [collaborator.id, 20],
    [id(83), 1],
  ]);
  const response = await libraryArtist(
    request(`service=spotify&id=${primary.id}&offset=20&revision=${first.revision}`),
    changed,
  );
  expect(response.status).toBe(409);
});

it.each([
  null,
  "{",
  "{}",
  JSON.stringify({ version: 1, capturedAt: 1, tracks: { [id(0)]: [] } }),
  JSON.stringify({ version: 1, capturedAt: 1, tracks: { [id(0)]: [primary, primary] } }),
])("requires a complete valid artist index: %s", async (raw) => {
  const current = cache();
  if (raw === null) {
    current.values.delete(artistCreditsKey);
  } else {
    current.values.set(artistCreditsKey, raw);
  }
  expect((await libraryArtist(request(), current)).status).toBe(503);
});

it.each([null, "{", JSON.stringify({ checked: 1, completed: 0, tracks: [track(0)] })])(
  "requires a ready published likes snapshot: %s",
  async (raw) => {
    const current = cache();
    if (raw === null) {
      current.values.delete("spotify:likes:v1");
    } else {
      current.values.set("spotify:likes:v1", raw);
    }
    expect((await libraryArtist(request(), current)).status).toBe(503);
  },
);

it.each([
  "",
  `id=${primary.id}`,
  `service=apple_music&id=${primary.id}`,
  "service=spotify&id=../private",
  `service=spotify&id=${primary.id}&offset=-1`,
  `service=spotify&id=${primary.id}&offset=1.5`,
  `service=spotify&id=${primary.id}&offset=9007199254740992`,
  `service=spotify&id=${primary.id}&offset=20`,
  `service=spotify&id=${primary.id}&revision=bad`,
  `service=spotify&id=${primary.id}&revision=${"A".repeat(64)}`,
  `service=spotify&id=${primary.id}&offset=0&offset=20`,
  `service=spotify&id=${primary.id}&extra=${"x".repeat(256)}`,
])("rejects malformed artist filters without reading cache: %s", async (query) => {
  const current = cache();
  expect((await libraryArtist(request(query), current)).status).toBe(400);
  expect(current.reads).toEqual([]);
});

it("rejects unsupported methods and handles storage failures without private diagnostics", async () => {
  const current = cache();
  const response = await libraryArtist(request(undefined, "POST"), current);
  expect(response.status).toBe(405);
  expect(response.headers.get("Allow")).toBe("GET");
  expect(current.reads).toEqual([]);
  const failed = await libraryArtist(request(), {
    ...current,
    get: async () => {
      throw new Error("PRIVATE_STORAGE_FAILURE");
    },
  });
  expect(failed.status).toBe(503);
  expect(await failed.text()).toBe("");
});

it("adds confirmed visible album artist references and invalidates revision when references change", async () => {
  const duet = `${primary.name}, ${collaborator.name}`;
  const current = cache(
    [track(0, duet), track(1), track(2, homonym.name)],
    { [id(0)]: [primary, collaborator], [id(1)]: [primary], [id(2)]: [homonym] },
    { ...visibleListening, tracks: [`spotify:track:${id(2)}`] },
  );
  const albumRequest = (revision?: string) =>
    new Request(
      `https://music.test/api/listening/library/album?service=spotify&id=${id(90)}${revision ? `&revision=${revision}` : ""}`,
    );
  const first = Schema.decodeUnknownSync(LibraryAlbumPage)(
    await (await libraryAlbum(albumRequest(), current)).json(),
  );
  expect(first.artistRefs).toEqual([
    { service: "spotify", ...primary },
    { service: "spotify", ...collaborator },
  ]);
  expect(first.items[0]?.artistRefs).toEqual(first.artistRefs);
  expect(first.items[1]?.artistRefs).toEqual([{ service: "spotify", ...primary }]);
  current.values.delete(artistCreditsKey);
  const plain = Schema.decodeUnknownSync(LibraryAlbumPage)(
    await (await libraryAlbum(albumRequest(), current)).json(),
  );
  expect(plain.artistRefs).toBeUndefined();
  expect(plain.items.every((item) => item.artistRefs === undefined)).toBe(true);
  expect((await libraryAlbum(albumRequest(first.revision), current)).status).toBe(409);
  current.values.set(artistCreditsKey, "{");
  expect((await libraryAlbum(albumRequest(), current)).status).toBe(200);
});
