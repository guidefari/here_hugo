// Wikimedia shards Commons files by the MD5 of their name. Workers without
// nodejs_compat and Bun's WebCrypto both lack MD5, so it is computed here.
const shifts = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const constants = Array.from({ length: 64 }, (_, i) =>
  Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32),
);

export function md5(text: string) {
  const input = new TextEncoder().encode(text);
  const length = ((input.length + 8) >>> 6) * 64 + 64;
  const bytes = new Uint8Array(length);
  bytes.set(input);
  bytes[input.length] = 0x80;
  const view = new DataView(bytes.buffer);
  view.setUint32(length - 8, (input.length * 8) >>> 0, true);
  view.setUint32(length - 4, Math.floor(input.length / 0x20_00_00_00), true);
  const state = new Uint32Array([0x67_45_23_01, 0xef_cd_ab_89, 0x98_ba_dc_fe, 0x10_32_54_76]);
  for (let block = 0; block < length; block += 64) {
    let a = state[0] ?? 0;
    let b = state[1] ?? 0;
    let c = state[2] ?? 0;
    let d = state[3] ?? 0;
    for (let i = 0; i < 64; i++) {
      const round = i >>> 4;
      const [f, g] =
        round === 0
          ? [(b & c) | (~b & d), i]
          : round === 1
            ? [(d & b) | (~d & c), (5 * i + 1) % 16]
            : round === 2
              ? [b ^ c ^ d, (3 * i + 5) % 16]
              : [c ^ (b | ~d), (7 * i) % 16];
      const sum = (a + f + (constants[i] ?? 0) + view.getUint32(block + g * 4, true)) >>> 0;
      const shift = shifts[round * 4 + (i % 4)] ?? 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((sum << shift) | (sum >>> (32 - shift)))) >>> 0;
    }
    state.set([(state[0] ?? 0) + a, (state[1] ?? 0) + b, (state[2] ?? 0) + c, (state[3] ?? 0) + d]);
  }
  const out = new DataView(new ArrayBuffer(16));
  state.forEach((word, i) => out.setUint32(i * 4, word, true));
  return [...new Uint8Array(out.buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const commonsFile =
  /^https?:\/\/commons\.wikimedia\.org\/wiki\/(?:Special:FilePath\/|File:)([^/?#\s]+)$/;

// A 330px thumbnail of a Commons file linked from Wikidata or MusicBrainz.
// 330px is one of Wikimedia's standard thumbnail widths.
export function commonsThumbnail(url: string) {
  const name = commonsFile.exec(url)?.[1];
  if (!name) {
    return null;
  }
  let file: string;
  try {
    file = decodeURIComponent(name).replaceAll(" ", "_");
  } catch {
    return null;
  }
  const extension = /\.(svg|png|jpe?g|gif)$/i.exec(file)?.[1]?.toLowerCase();
  if (!extension) {
    return null;
  }
  const hash = md5(file);
  const path = encodeURIComponent(file);
  const suffix = extension === "svg" ? ".png" : "";
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hash[0]}/${hash.slice(0, 2)}/${path}/330px-${path}${suffix}`;
}
