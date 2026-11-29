import { Route, Router } from "@effect/ui";

export const ResearchRoutes = Route.union({ Page: Route.make("/*") });
export const locationHref = (location: Router.Location): string => location.url + location.hash;
