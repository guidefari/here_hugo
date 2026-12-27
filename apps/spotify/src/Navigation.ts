import { Room, Message, Icon } from "./room";
import type { Model } from "./room";
import { routeHref } from "./route";
import { remindersAvailable, remindersEnabled } from "./data";
import { AboutButton } from "./About";
import { icons } from "./icons";
import { currentSection, sections } from "./section";

const SectionLinks = Room.fragment((h, m: typeof Model.Type) => {
  const current = currentSection(m.view);
  return sections.map((section) =>
    h.a
      .key(section.id)
      .attr("href", routeHref(section.views[0]?.view ?? "recent", m.month))
      .attr("aria-current", current?.id === section.id ? "page" : undefined)
      .children(Icon(h, section.icon), h.span.children(section.label)),
  );
});

const viewIcons = {
  recent: icons.headphones,
  timeline: icons.headphones,
  artists: icons.person,
  albums: icons.disc,
  tracks: icons.note,
  forgotten: icons.recent,
  history: icons.calendar,
  saved: icons.heart,
  playlists: icons.playlist,
  labels: icons.tag,
} as const;

export const SideNav = Room.fragment((h, m: typeof Model.Type) => {
  const current = currentSection(m.view);
  return h.nav
    .class("side-nav")
    .attr("aria-label", "Sections")
    .children(
      ...sections.map((section) => {
        const links = section.peers ? section.views : section.views.slice(0, 1);
        return h.div.key(section.id).children(
          section.peers ? h.p.class("side-heading").children(section.label) : null,
          ...links.map((link) => {
            const label = section.peers ? link.label : section.label;
            const active = section.peers ? m.view === link.view : current?.id === section.id;
            return h.a
              .key(link.view)
              .attr("href", routeHref(link.view, m.month))
              .attr("title", label)
              .attr("aria-current", active ? "page" : undefined)
              .children(Icon(h, viewIcons[link.view]), h.span.children(label));
          }),
        );
      }),
    );
});

export const TabBar = Room.fragment((h, m: typeof Model.Type) =>
  h.nav
    .class("tab-bar")
    .attr("aria-label", "Sections, bottom bar")
    .children(...SectionLinks(h, m)),
);

export const SubTabs = Room.fragment((h, m: typeof Model.Type) => {
  const section = currentSection(m.view);
  if (!section) {
    return h.div.class("sub-tabs");
  }
  const stats = section.id === "history" && m.archive;
  if (!section.peers && !stats) {
    return h.div.class("sub-tabs");
  }
  return h.nav
    .class("sub-tabs")
    .attr("aria-label", `${section.label} views`)
    .children(
      ...(section.peers ? section.views : []).map((link) =>
        h.a
          .key(link.view)
          .attr("href", routeHref(link.view, m.month))
          .attr("aria-current", m.view === link.view ? "page" : undefined)
          .children(link.label),
      ),
      stats
        ? h.button.on("click", Message.ToggledStats()).children(m.stats ? "Records" : "Statistics")
        : null,
    );
});

export const UpcomingLink = Room.fragment((h, m: typeof Model.Type) =>
  remindersAvailable
    ? h.a
        .class("upcoming-link")
        .attr("href", remindersEnabled ? "#/upcoming" : "https://music.guidefari.com/#/upcoming")
        .attr("aria-label", "Upcoming reminders")
        .attr("aria-current", m.view === "upcoming" ? "page" : undefined)
        .children(Icon(h, icons.bell))
    : null,
);

export const Utilities = Room.fragment((h, m: typeof Model.Type) =>
  h.div.class("utilities").children(UpcomingLink(h, m), AboutButton(h)),
);
