import {
  albumCreditHref,
  artistCreditHref,
  creditParts,
  isSpotifySample,
  namesFor,
} from "../credit-links";

type Credited = {
  readonly uri: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
};

function credit(text: string, href: string | null) {
  if (!href) {
    return text;
  }
  const link = document.createElement("a");
  link.href = href;
  link.textContent = text;
  return link;
}

const joined = (...sections: ReadonlyArray<ReadonlyArray<Node | string>>) =>
  sections
    .filter((section) => section.length)
    .flatMap((section, index) => (index ? [" · ", ...section] : section));

const artistNodes = ({ artist, uri }: Credited, commaNames: ReadonlyArray<string>) =>
  creditParts(artist, namesFor(isSpotifySample(uri), commaNames))
    .filter(Boolean)
    .flatMap((part, index) => {
      const node = credit(part, artistCreditHref(part));
      return index ? [", ", node] : [node];
    });

const albumNodes = ({ artist, album }: Credited) =>
  album ? [credit(album, albumCreditHref(artist, album))] : [];

export function trackCredit(track: Credited, commaNames: ReadonlyArray<string>) {
  const line = document.createElement("p");
  line.append(...joined(artistNodes(track, commaNames), albumNodes(track)));
  return line;
}

function rankParts(
  key: string,
  group: string,
  track: Credited | undefined,
  commaNames: ReadonlyArray<string>,
) {
  if (!track) {
    return [key];
  }
  if (group === "Albums") {
    const album = track.album ? albumNodes(track) : ["Unknown album"];
    return joined(album, artistNodes(track, commaNames));
  }
  if (group === "Tracks") {
    return joined([track.title], artistNodes(track, commaNames));
  }
  return artistNodes(track, commaNames);
}

export function rankName(
  key: string,
  group: string,
  track: Credited | undefined,
  commaNames: ReadonlyArray<string>,
) {
  const name = document.createElement("span");
  name.append(...rankParts(key, group, track, commaNames));
  return name;
}
