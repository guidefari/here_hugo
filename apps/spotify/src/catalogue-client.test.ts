import { expect, it } from "vitest";
import { retryRequest } from "./catalogue-client";

it("retries transient responses and honours Retry-After", async () => {
  let calls = 0;
  const waits: Array<number> = [];
  const response = await retryRequest(
    async () =>
      ++calls === 1
        ? new Response(null, { status: 429, headers: { "Retry-After": "2" } })
        : new Response("ok"),
    new AbortController().signal,
    async (ms) => {
      waits.push(ms);
    },
  );
  expect(response.status).toBe(200);
  expect(calls).toBe(2);
  expect(waits).toEqual([2000]);
});
it("caps retries at three attempts and leaves permanent errors alone", async () => {
  let calls = 0;
  await retryRequest(
    async () => {
      calls++;
      return new Response(null, { status: 503 });
    },
    new AbortController().signal,
    async () => {},
  );
  expect(calls).toBe(3);
  calls = 0;
  await retryRequest(
    async () => {
      calls++;
      return new Response(null, { status: 403 });
    },
    new AbortController().signal,
    async () => {},
  );
  expect(calls).toBe(1);
});
it("retries network failures but never retries a cancelled request", async () => {
  let calls = 0;
  const abort = new AbortController();
  const response = await retryRequest(
    async () => {
      if (++calls === 1) {
        throw new Error("Offline");
      }
      return new Response("ok");
    },
    abort.signal,
    async () => {},
  );
  expect(response.ok).toBe(true);
  abort.abort();
  await expect(
    retryRequest(async () => {
      throw new Error("Should not run");
    }, abort.signal),
  ).rejects.toThrow();
  expect(calls).toBe(2);
});
