import { Schema } from "effect";
import { Catalogue } from "../../apps/spotify/src/playlists";
import { publicProjection } from "../../packages/spotify-api/catalogue-admin";
import { hiddenPlaylistsKey } from "../../packages/spotify-api/playlist-sync";
import { hiddenFrom } from "./hidden-playlists";

const input = Schema.decodeUnknownSync(Schema.fromJsonString(Catalogue))(await Bun.stdin.text());
const value = publicProjection(input, [], input.revision ?? 0);
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!account || !token) {
  throw new Error("Cloudflare publishing credentials unavailable");
}
const base = `https://api.cloudflare.com/client/v4/accounts/${account}`;
const headers = { Authorization: `Bearer ${token}` };
const bindings = Schema.Struct({
  success: Schema.Boolean,
  result: Schema.Struct({
    bindings: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        namespace_id: Schema.optionalKey(Schema.String),
      }),
    ),
  }),
});
const settings = await fetch(`${base}/workers/scripts/here-spotify-prod/settings`, {
  headers,
  signal: AbortSignal.timeout(10_000),
});
if (!settings.ok) {
  throw new Error("Cannot locate playlist store");
}
const settingsData = Schema.decodeUnknownSync(bindings)(await settings.json());
const namespace = settingsData.result.bindings.find((b) => b.name === "CURRENT")?.namespace_id;
if (!namespace) {
  throw new Error("Playlist store unavailable");
}
const hidden = await fetch(
  `${base}/storage/kv/namespaces/${namespace}/values/${hiddenPlaylistsKey}`,
  {
    method: "PUT",
    headers: { ...headers, "Content-Type": "text/plain" },
    body: JSON.stringify(hiddenFrom(value.playlists)),
    signal: AbortSignal.timeout(15_000),
  },
);
if (!hidden.ok) {
  throw new Error("Hidden playlist list publishing failed");
}
const response = await fetch(`${base}/storage/kv/namespaces/${namespace}/values/catalogue:public`, {
  method: "PUT",
  headers: { ...headers, "Content-Type": "text/plain" },
  body: JSON.stringify(value),
  signal: AbortSignal.timeout(15_000),
});
const result = Schema.decodeUnknownSync(Schema.Struct({ success: Schema.Boolean }))(
  await response.json(),
);
if (!response.ok || !result.success) {
  throw new Error("Catalogue publishing failed");
}
console.log(JSON.stringify({ published: value.playlists.length, revision: value.revision }));
