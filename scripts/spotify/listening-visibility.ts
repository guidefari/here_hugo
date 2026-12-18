import { Schema } from "effect";
import { ListeningVisibility } from "../../packages/spotify-api/listening";
import { cloudRequest, musicBindings } from "./cloud-admin";

const file = process.argv[2];
if (!file || process.argv.length !== 3) {
  throw new Error("Usage: bun scripts/spotify/listening-visibility.ts <policy.json>");
}
const policy = Schema.decodeUnknownSync(ListeningVisibility)(await Bun.file(file).json());
const namespace = (await musicBindings()).find(
  (binding) => binding.name === "CURRENT",
)?.namespace_id;
if (!namespace) {
  throw new Error("CURRENT binding unavailable; no visibility changes made");
}
const result = Schema.decodeUnknownSync(Schema.Struct({ success: Schema.Boolean }))(
  await (
    await cloudRequest(`/storage/kv/namespaces/${namespace}/values/listening%3Ahidden`, {
      method: "PUT",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(policy),
    })
  ).json(),
);
if (!result.success) {
  throw new Error("Visibility update unconfirmed; inspect the stored policy before retrying");
}
console.log(
  JSON.stringify({
    updated: true,
    hiddenTracks: policy.tracks.length,
    hiddenArtists: policy.artists.length,
    hiddenAlbums: policy.albums.length,
    propagation: "Allow KV propagation and refresh loaded pages. History records are not deleted.",
  }),
);
