import { remindersEnabled, safeLink } from "./data";
import { icons } from "./icons";
import { providerName } from "./provider";
import { ReminderAction } from "./ReminderAction";
import { spotifyTargetFromUrl } from "../shared/owner-player";
import { QueueButton } from "./OwnerPlayerControls";
import type { OwnerPlayback } from "./OwnerPlayerControls";
import { Icon, Room } from "./room";

type Remind = {
  readonly kind: "track" | "artist" | "album" | "playlist";
  readonly title: string;
  readonly url?: string | null;
};

type Input = {
  readonly id: string;
  readonly title: string;
  readonly external: string | null;
  readonly remind: Remind | null;
  readonly queue?: { readonly url: string | null; readonly playback: OwnerPlayback };
};

const dots = "M5 12h.01M12 12h.01M19 12h.01";

export const OpenLink = Room.fragment((h, input: { title: string; href: string }) =>
  h.a
    .class("row-open")
    .attr("href", input.href)
    .attr("target", "_blank")
    .attr("rel", "noreferrer")
    .attr("aria-label", `Open ${input.title} on ${providerName(input.href)}`)
    .children(Icon(h, icons.open), h.span.children(`Open on ${providerName(input.href)}`)),
);

export const RowActions = Room.fragment((h, input: Input) => {
  const open = safeLink(input.external);
  const remind = remindersEnabled ? input.remind : null;
  const url = input.queue?.url;
  const playback = input.queue?.playback;
  const queue =
    url && playback && spotifyTargetFromUrl(url)?.uri
      ? QueueButton(h, { url, title: input.title, playback, class: "row-queue" })
      : null;
  if (open && remind) {
    const anchor = { "--anchor": `--${input.id}` };
    return h.div.class("row-actions").children(
      queue,
      h.button
        .class("row-more")
        .attr("type", "button")
        .attr("popovertarget", input.id)
        .attr("aria-label", `More actions for ${input.title}`)
        .style(anchor)
        .children(Icon(h, dots)),
      h.div
        .class("row-menu")
        .id(input.id)
        .attr("role", "group")
        .attr("aria-label", `Actions for ${input.title}`)
        .popover("auto", false)
        .style(anchor)
        .children(OpenLink(h, { title: input.title, href: open }), ReminderAction(h, remind)),
    );
  }
  return h.div
    .class("row-actions")
    .children(
      queue,
      remind ? ReminderAction(h, remind, true) : null,
      !remind && open ? OpenLink(h, { title: input.title, href: open }) : null,
    );
});
