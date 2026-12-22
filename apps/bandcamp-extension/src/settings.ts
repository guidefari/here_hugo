import {
  bandcampAccessIssuer,
  bandcampConnectPath,
  bandcampResource,
} from "../../../packages/spotify-api/bandcamp";

export const build = process.env.BANDCAMP_BUILD || "";
export const resource = process.env.BANDCAMP_RESOURCE || bandcampResource;
export const room = new URL(resource).origin;
export const connectUrl = `${room}${bandcampConnectPath}`;
export const issuer = process.env.BANDCAMP_ISSUER || bandcampAccessIssuer;
export const bandcampApi = process.env.BANDCAMP_API || "https://bandcamp.com/api/mobile/24";
