import { splitSpotifyCredit } from "../shared/credit-split";
import { creditHref } from "./route";

const unknown = /^unknown(?: artist| album)?$/i;
const named = (text: string) => !unknown.test(text.trim());

export type CommaNames = ReadonlyArray<string> | null;

export const namesFor = (spotify: boolean, commaNames: ReadonlyArray<string>): CommaNames =>
  spotify ? commaNames : null;

export const creditParts = (credit: string, commaNames: CommaNames) =>
  commaNames ? splitSpotifyCredit(credit, commaNames) : [credit];

export const isSpotifyUrl = (url: string | null) =>
  url?.startsWith("https://open.spotify.com/") === true;

export const isSpotifySample = (uri: string | null) => !uri?.startsWith("lastfm:");

export const artistCreditHref = (artist: string) => (named(artist) ? creditHref(artist) : null);

export const albumCreditHref = (artist: string, album: string) =>
  album.trim() && named(artist) && named(album) ? creditHref(artist, album) : null;
