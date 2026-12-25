import { Effect, Schema } from "effect";
import { makeSpotifyLayer, SpotifyRequest } from "@planetaryescape/opensound";
import {
  collectionScopes,
  controlScopes,
  includesControl,
  includesPlaylists,
  playbackSession,
  playlistScope,
} from "../../packages/spotify-api/token-store";
import { cloudRequest, musicBindings } from "./cloud-admin";
import { seedHiddenPlaylists } from "./hidden-playlists";

const namespace = (await musicBindings()).find(
  (binding) => binding.name === "CURRENT",
)?.namespace_id;
if (!namespace) {
  throw new Error("Current Spotify connection unavailable");
}
const prefix = `/storage/kv/namespaces/${namespace}/values`;
const store = {
  get: async (key: string) => (await cloudRequest(`${prefix}/${encodeURIComponent(key)}`)).text(),
  put: async (key: string, value: string) => {
    await cloudRequest(`${prefix}/${encodeURIComponent(key)}`, { method: "PUT", body: value });
  },
};
const session = await playbackSession(store);
const granted =
  Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Struct({ scope: Schema.optionalKey(Schema.String) })),
  )(await store.get("grant")).scope ?? "";
const base =
  process.argv.includes("--control") || includesControl(granted) ? controlScopes : collectionScopes;
const playlists = process.argv.includes("--playlists") || includesPlaylists(granted);
const requestedScopes = playlists ? `${base} ${playlistScope}` : base;
if (playlists) {
  await seedHiddenPlaylists(store);
}
const account = await Effect.gen(function* () {
  const client = yield* SpotifyRequest;
  return yield* client.getJsonWithSchema("/me", Schema.Struct({ id: Schema.NonEmptyString }));
}).pipe(Effect.provide(makeSpotifyLayer(session)), Effect.timeout("20 seconds"), Effect.runPromise);
const redirect = "https://spotify.guidefari.com/api/auth/spotify/callback";
const state = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");
const verifier = Buffer.from(crypto.getRandomValues(new Uint8Array(48))).toString("base64url");
const digest = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
const key = `connect:${Buffer.from(await digest(state)).toString("hex")}`;
const expires = Date.now() + 600_000;
await cloudRequest(`${prefix}/${key}?expiration_ttl=600`, {
  method: "PUT",
  body: JSON.stringify({
    clientId: session.clientId,
    verifier,
    expires,
    scope: requestedScopes,
    accountId: account.id,
  }),
});
const url = new URL("https://accounts.spotify.com/authorize");
url.search = new URLSearchParams({
  response_type: "code",
  client_id: session.clientId,
  redirect_uri: redirect,
  scope: requestedScopes,
  state,
  code_challenge_method: "S256",
  code_challenge: Buffer.from(await digest(verifier)).toString("base64url"),
  show_dialog: "true",
}).toString();
console.log(
  JSON.stringify({ authorizationUrl: url.toString(), expiresAt: new Date(expires).toISOString() }),
);
