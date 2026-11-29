import { describe, expect, test } from "vitest";
import research from "./site-worker";

const environment = {
  ASSETS: { fetch: async (request: Request) => new Response(`Research: ${new URL(request.url).pathname}`) },
};

describe("Research hosting", () => {
  test("GPU scenes use the Research bundle and models stay under their GPU asset path", async () => {
    const scene = await research.fetch(new Request("https://research.guidefari.com/gpu/scenes/noise-beams?seed=12"), environment);
    expect(await scene.text()).toBe("Research: /index.html");
    const model = await research.fetch(new Request("https://research.guidefari.com/gpu/models/selfie_segmenter.tflite"), environment);
    expect(await model.text()).toBe("Research: /gpu/models/selfie_segmenter.tflite");
  });

  test("the GPU landing URL canonicalizes its trailing slash without losing queries", async () => {
    const response = await research.fetch(new Request("https://research.guidefari.com/gpu?source=blog"), environment);
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://research.guidefari.com/gpu/?source=blog");
  });

  test("the library, wheel atlas, reports and similarly named paths remain Research assets", async () => {
    await Promise.all(["/", "/wheels/", "/reports/sops/", "/gpu-not-a-scene/"].map(async (path) => {
      const response = await research.fetch(new Request(`https://research.guidefari.com${path}`), environment);
      expect(await response.text()).toBe(`Research: ${path}`);
    }));
  });
});
