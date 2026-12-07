import { describe, expect, it } from "vitest";
import { isPlaygroundPath } from "./play-isolation";
import worker from "./site-worker";

function environmentReturning(init: ResponseInit & { readonly body?: string }) {
  const requests: Array<Request> = [];
  return {
    requests,
    environment: {
      ASSETS: {
        fetch: async (request: Request) => {
          requests.push(request);
          return new Response(init.body ?? "ok", init);
        },
      },
    },
  };
}

describe("isPlaygroundPath", () => {
  it.each([
    "/play",
    "/play/",
    "/play/snapshots/day-03/04-worker-pool.json",
    "/play/snapshots/index.json",
  ])("matches %s", (path) => expect(isPlaygroundPath(path)).toBe(true));

  it.each(["/", "/playlist/", "/plays", "/writing/play/", "/_astro/play.js"])(
    "ignores %s",
    (path) => expect(isPlaygroundPath(path)).toBe(false),
  );
});

describe("site worker", () => {
  it("adds cross-origin isolation headers to playground responses", async () => {
    const { environment } = environmentReturning({
      status: 200,
      headers: { "content-type": "text/html", "cache-control": "public, max-age=0" },
      body: "<h1>Playground</h1>",
    });
    const response = await worker.fetch(
      new Request("https://guidefari.com/play/?snapshot=day-03/04-worker-pool"),
      environment,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cross-origin-opener-policy")).toBe("same-origin");
    expect(response.headers.get("cross-origin-embedder-policy")).toBe("require-corp");
    expect(response.headers.get("content-type")).toBe("text/html");
    expect(response.headers.get("cache-control")).toBe("public, max-age=0");
    expect(await response.text()).toBe("<h1>Playground</h1>");
  });

  it("keeps redirect status and location for /play", async () => {
    const { environment } = environmentReturning({
      status: 307,
      headers: { location: "/play/" },
      body: "",
    });
    const response = await worker.fetch(new Request("https://guidefari.com/play"), environment);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/play/");
    expect(response.headers.get("cross-origin-embedder-policy")).toBe("require-corp");
  });

  it("leaves other responses untouched", async () => {
    const { environment } = environmentReturning({
      status: 200,
      headers: { "content-type": "text/html" },
    });
    const response = await worker.fetch(new Request("https://guidefari.com/writing/"), environment);

    expect(response.headers.get("cross-origin-opener-policy")).toBeNull();
    expect(response.headers.get("cross-origin-embedder-policy")).toBeNull();
  });

  it("redirects www to the apex domain without touching assets", async () => {
    const { environment, requests } = environmentReturning({ status: 200 });
    const response = await worker.fetch(
      new Request("https://www.guidefari.com/play/"),
      environment,
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://guidefari.com/play/");
    expect(requests).toHaveLength(0);
  });
});
