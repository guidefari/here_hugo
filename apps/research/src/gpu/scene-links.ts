import type { AppRoute } from "./route";

export type SceneLink = Readonly<{
  label: string;
  shortLabel: string;
  href: string;
  routeTag: Exclude<AppRoute["_tag"], "NotFound">;
}>;

export const sceneLinks: ReadonlyArray<SceneLink> = [
  {
    label: "Random Dots",
    shortLabel: "Dots",
    href: "/gpu/scenes/random-dots",
    routeTag: "RandomDots",
  },
  {
    label: "Noise Beams",
    shortLabel: "Beams",
    href: "/gpu/scenes/noise-beams",
    routeTag: "NoiseBeams",
  },
  {
    label: "Image Mosaic",
    shortLabel: "Mosaic",
    href: "/gpu/scenes/image-mosaic",
    routeTag: "ImageMosaic",
  },
  {
    label: "Mosaic Mirror",
    shortLabel: "Mirror",
    href: "/gpu/scenes/mosaic-mirror",
    routeTag: "MosaicMirror",
  },
];
