import { afterEach, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalogueAdmin } from "./catalogue-admin";

const directories: Array<string> = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});
it("persists local visibility and publishes only after an authenticated explicit action", async () => {
  const directory = await mkdtemp(join(tmpdir(), "playlist-visibility-"));
  directories.push(directory);
  let published = 0;
  const admin = catalogueAdmin(directory, async (value) => {
    published = value.playlists.length;
  });
  const origin = "http://127.0.0.1:43127";
  const page = await admin.handle(new Request(`${origin}/api/playlists`), origin);
  const body: unknown = await page?.json();
  if (typeof body !== "object" || !body || !("token" in body) || typeof body.token !== "string") {
    throw new Error("Missing token");
  }
  const token = body.token;
  const post = (path: string, value: unknown, from = origin) =>
    admin.handle(
      new Request(`${origin}/api/playlists/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: from, "X-Local-Token": token },
        body: JSON.stringify(value),
      }),
      origin,
    );
  expect(
    (
      await post(
        "visibility",
        { id: "5vhNkJdvdPCs7GhLZDJ7R5", visible: false, revision: 0 },
        "https://evil.example",
      )
    )?.status,
  ).toBe(403);
  expect(
    (await post("visibility", { id: "5vhNkJdvdPCs7GhLZDJ7R5", visible: false, revision: 0 }))
      ?.status,
  ).toBe(200);
  expect(published).toBe(0);
  const restarted = catalogueAdmin(directory, async () => {});
  const restored = await restarted.handle(new Request(`${origin}/api/playlists`), origin);
  expect(await restored?.json()).toMatchObject({
    hidden: ["5vhNkJdvdPCs7GhLZDJ7R5"],
    revision: 1,
    dirty: true,
  });
  expect((await post("publish", { revision: 0 }))?.status).toBe(409);
  expect((await post("publish", { revision: 1 }))?.status).toBe(200);
  expect(published).toBe(524);
});
