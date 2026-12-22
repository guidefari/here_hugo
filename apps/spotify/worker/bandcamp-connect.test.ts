import { expect, it, vi } from "vitest";
import {
  bandcampClientId,
  bandcampExtensionCallback,
  bandcampExtensionOrigin,
  bandcampResource,
} from "../../../packages/spotify-api/bandcamp";
import { bandcampConnect } from "./bandcamp-connect";

const post = (body: string, origin: string | null = bandcampExtensionOrigin) =>
  new Request("https://music.guidefari.com/api/connect/bandcamp", {
    method: "POST",
    body,
    headers: origin ? { Origin: origin } : {},
  });
const verifier = "v".repeat(43);
const code = JSON.stringify({ grant: "code", code: "abc", verifier });

const refused = async () => Response.json({ error: "invalid_grant" }, { status: 400 });
const offline = () => Promise.reject(new TypeError("network"));
const redirect = async () => new Response(null, { status: 302 });

it("swaps a code using only this client, callback and resource", async () => {
  const transport = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ access_token: "a" }, { headers: { "Set-Cookie": "session=1" } }),
  );
  const response = await bandcampConnect(post(code), transport);
  expect([response.status, await response.json()]).toEqual([200, { access_token: "a" }]);
  expect(response.headers.get("Set-Cookie")).toBeNull();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const [url, init] = transport.mock.calls[0] ?? [];
  expect(url).toMatch(
    /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\/cdn-cgi\/access\/oauth\/token$/,
  );
  expect(init?.headers).toBeUndefined();
  expect(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual({
    grant_type: "authorization_code",
    code: "abc",
    code_verifier: verifier,
    redirect_uri: bandcampExtensionCallback,
    client_id: bandcampClientId,
    resource: bandcampResource,
  });
});

it("passes a refused renewal back so the extension can ask for a sign-in", async () => {
  const body = JSON.stringify({ grant: "refresh", refreshToken: "old" });
  const response = await bandcampConnect(post(body), refused);
  expect([response.status, await response.json()]).toEqual([400, { error: "invalid_grant" }]);
});

it.each([
  ["another site", post(code, "https://example.com"), 403],
  ["no origin", post(code, null), 403],
  ["text", post("nope"), 400],
  [
    "a chosen client",
    post(JSON.stringify({ grant: "code", code: "a", verifier, client: "x" })),
    400,
  ],
  [
    "an oversized body",
    post(JSON.stringify({ grant: "refresh", refreshToken: "x".repeat(20_000) })),
    400,
  ],
])("never contacts Access for %s", async (_, request, status) => {
  const transport = vi.fn(async () => Response.json({}));
  expect((await bandcampConnect(request, transport)).status).toBe(status);
  expect(transport).not.toHaveBeenCalled();
});

it("asks for a retry when Access can't be reached or redirects", async () => {
  expect((await bandcampConnect(post(code), offline)).status).toBe(503);
  expect((await bandcampConnect(post(code), redirect)).status).toBe(503);
});
