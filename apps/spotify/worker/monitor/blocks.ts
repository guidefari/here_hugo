import { Effect, Schema } from "effect";
import {
  SpotifyBlock,
  spotifyBlocks,
  spotifyGroups,
} from "../../../../packages/spotify-api/cooldown";
import type { SpotifyGroup } from "../../../../packages/spotify-api/cooldown";
import type { Store } from "../../../../packages/spotify-api/token-store";

export const blocksKey = "collector:v1:blocks";
const Blocks = Schema.Array(
  Schema.Struct({ group: Schema.Literals(spotifyGroups), ...SpotifyBlock.fields }),
);
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Blocks));

const names: Record<SpotifyGroup, string> = {
  history: "play history",
  playback: "now playing",
  likes: "Liked Songs",
  catalog: "album lookups for record labels",
};
const reasons: Record<(typeof SpotifyBlock.Type)["kind"], string> = {
  quota: "the Spotify quota for it is used up",
  rate: "Spotify asked us to slow down",
  budget: "it reached our own daily limit",
  unknown: "Spotify refused it without a reason",
};

export async function shareBlocks(
  store: Store,
  monitor: Pick<Store, "put"> | undefined,
  now: number,
) {
  if (!monitor) {
    return;
  }
  try {
    const blocks = await spotifyBlocks(store, now);
    if (blocks.length) {
      await monitor.put(blocksKey, JSON.stringify(blocks));
    }
  } catch {
    await Effect.runPromise(Effect.logWarning("Spotify block details unavailable"));
  }
}

export function blockReader(stored: string | null, now: number) {
  const parsed = decode(stored);
  const active = parsed._tag === "Some" ? parsed.value.filter(({ until }) => until > now) : [];
  return {
    refused: (group: SpotifyGroup) =>
      active.some((block) => block.group === group && block.kind !== "budget"),
    describe: (group: SpotifyGroup) => {
      const block = active.find((entry) => entry.group === group);
      return block
        ? `Paused: ${names[group]}, because ${reasons[block.kind]}. It can resume at ${new Date(block.until).toUTCString()}.`
        : null;
    },
  };
}
