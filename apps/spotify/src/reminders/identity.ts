import {
  albumCreditHref,
  artistCreditHref,
  creditParts,
  isSpotifyUrl,
  namesFor,
} from "../credit-links";
import type { MusicTarget } from "../../shared/reminders";
import { element, musicLink } from "./controls";

type Identity = {
  readonly kind: MusicTarget["kind"] | null;
  readonly title: string;
  readonly artistName: string;
  readonly url: string;
  readonly newTab?: boolean;
  readonly commaNames: ReadonlyArray<string>;
};

export function reminderKind(url: string): MusicTarget["kind"] | null {
  const path = /\/(artist|album|playlist|track|song)\//.exec(url)?.[1];
  if (path === "song") {
    return "track";
  }
  if (path === "artist" || path === "album" || path === "playlist" || path === "track") {
    return path;
  }
  return null;
}

function creditLink(text: string, href: string, newTab: boolean) {
  const link = element("a", "", text);
  link.href = href;
  if (newTab) {
    link.target = "_blank";
    link.rel = "noreferrer";
  }
  return link;
}

function artistNodes({ artistName, url, newTab = false, commaNames }: Identity) {
  return creditParts(artistName, namesFor(isSpotifyUrl(url), commaNames)).flatMap((part, index) => {
    const href = artistCreditHref(part);
    const node = href ? creditLink(part, href, newTab) : part;
    return index ? [", ", node] : [node];
  });
}

function titleCredit({ kind, title, artistName }: Identity) {
  if (kind === "artist") {
    return artistCreditHref(title);
  }
  return kind === "album" ? albumCreditHref(artistName, title) : null;
}

export function reminderIdentity(identity: Identity) {
  const { kind, title, artistName, url, newTab = false } = identity;
  const href = titleCredit(identity);
  const node = element(
    "div",
    "reminder-identity",
    href ? creditLink(title, href, newTab) : musicLink(title, url),
    element("p", "reminder-muted", ...(kind === "playlist" ? [artistName] : artistNodes(identity))),
  );
  if (href && url.startsWith("https://")) {
    node.append(musicLink("Open in provider", url));
  }
  return node;
}
