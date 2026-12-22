import { breadth, modules, routes } from "../foundations/curriculum";
import { breadthHref, moduleHref, moduleLabel, routeHref } from "../foundations/map";
import { sceneLinks } from "../gpu/scene-links";
import { engineHref, partHref, parts } from "../m54/parts";
import { catalogue, wheelHref } from "../wheels/catalogue";

type PageLink = {
  readonly title: string;
  readonly href: string;
};

export type PageGroup = {
  readonly id: string;
  readonly title: string;
  readonly reload: boolean;
  readonly pages: ReadonlyArray<PageLink>;
};

export const pageGroups: ReadonlyArray<PageGroup> = [
  {
    id: "gpu-scenes",
    title: "GPU experiments",
    reload: true,
    pages: sceneLinks.map((scene) => ({ title: scene.label, href: scene.href })),
  },
  {
    id: "visual-studies",
    title: "Visual studies",
    reload: false,
    pages: [{ title: "E46 reference board", href: "/e46/" }],
  },
  {
    id: "m54-engine",
    title: "Inside the BMW M54",
    reload: false,
    pages: [
      { title: "The whole engine", href: engineHref },
      ...parts.map((part) => ({ title: part.name, href: partHref(part.id) })),
    ],
  },
  {
    id: "foundations-modules",
    title: "Foundations modules",
    reload: false,
    pages: modules.map((module) => ({ title: moduleLabel(module), href: moduleHref(module) })),
  },
  {
    id: "foundations-breadth",
    title: "Foundations breadth",
    reload: false,
    pages: breadth.map((area) => ({ title: area.title, href: breadthHref(area) })),
  },
  {
    id: "project-routes",
    title: "Project routes",
    reload: false,
    pages: routes.map((route) => ({ title: route.question, href: routeHref(route) })),
  },
  {
    id: "wheel-studies",
    title: "Wheel studies",
    reload: false,
    pages: catalogue.map((wheel) => ({
      title: `${wheel.label}: ${wheel.name}`,
      href: wheelHref(wheel),
    })),
  },
];
