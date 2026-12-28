import { safeLink } from "./data";
import { providerName } from "./provider";
import { Cover, Room } from "./room";
import type { Slot } from "./slot";

type Art = {
  readonly front: string | null;
  readonly behind?: ReadonlyArray<string>;
};

const peeking = 4;

const Stack = Room.fragment((h, { front, behind = [] }: Art, title: string) =>
  h.div
    .class(behind.length ? "cover-stack bin" : "cover-stack")
    .children(
      ...behind.slice(0, peeking).map((art) => Cover(h, art, "", "behind")),
      Cover(h, front, title, "header"),
    ),
);

export const binOf = (covers: ReadonlyArray<string | null>): Art => {
  const [front = null, ...behind] = new Set(covers.filter((cover) => cover !== null));
  return { front, behind };
};

type Input = {
  readonly title: string;
  readonly art?: Art | null;
  readonly picture?: Slot;
  readonly credit?: Slot;
  readonly release?: Slot;
  readonly meta?: string | null;
  readonly note?: string | null;
  readonly actions?: Slot;
  readonly details?: Slot;
};

export const PageHeader = Room.fragment((h, input: Input) =>
  h.header
    .class(input.art || input.picture ? "page-header has-art" : "page-header")
    .children(
      input.picture ?? (input.art ? Stack(h, input.art, input.title) : null),
      h.div
        .class("page-text")
        .children(
          h.h1.children(input.title),
          input.credit ? h.div.class("page-credit").children(input.credit) : null,
          input.release ? h.p.class("page-release").children(input.release) : null,
          input.meta ? h.p.class("page-meta").children(input.meta) : null,
          input.note ? h.p.class("page-note").children(input.note) : null,
          input.details,
          input.actions ? h.div.class("page-actions").children(input.actions) : null,
        ),
    ),
);

export const OpenIn = Room.fragment((h, url: string | null, service?: string) => {
  const link = safeLink(url);
  return link
    ? h.a
        .class("button")
        .attr("href", link)
        .attr("target", "_blank")
        .attr("rel", "noreferrer")
        .children(`Open in ${service ?? providerName(link) ?? "a new tab"}`)
    : null;
});
