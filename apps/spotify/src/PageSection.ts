import { Room } from "./room";
import type { Slot, Slots } from "./slot";

export const tones = { plays: "1", albums: "2", people: "3", playlists: "4", saved: "5" } as const;

type DividerInput = {
  readonly label: string;
  readonly note: string | null;
  readonly tone: string;
  readonly level?: "h2" | "h3";
  readonly action?: Slot;
};

export const Divider = Room.fragment((h, input: DividerInput) =>
  h.div
    .class("divider")
    .attr("data-tone", input.tone)
    .children(
      (input.level === "h3" ? h.h3 : h.h2).children(input.label),
      input.note ? h.span.children(input.note) : null,
      input.action,
    ),
);

type Input = {
  readonly title: string;
  readonly holds: keyof typeof tones;
  readonly note?: string | null;
  readonly class?: string;
  readonly action?: Slot;
};

export const Section = Room.fragment((h, input: Input, content: Slots) =>
  h.section
    .class(input.class ? `section ${input.class}` : "section")
    .attr("aria-label", input.title)
    .children(
      Divider(h, {
        label: input.title,
        note: input.note ?? null,
        tone: tones[input.holds],
        action: input.action ?? null,
      }),
      ...content,
    ),
);

export const ShowRest = Room.fragment((h, label: string, content: Slot) =>
  h.details.class("show-rest").children(h.summary.children(label), content),
);
