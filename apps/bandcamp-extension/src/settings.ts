import { bandcampResource } from "../../../packages/spotify-api/bandcamp";

export const resource = process.env.BANDCAMP_RESOURCE || bandcampResource;
export const room = new URL(resource).origin;
export const bandcampApi = process.env.BANDCAMP_API || "https://bandcamp.com/api/mobile/24";
