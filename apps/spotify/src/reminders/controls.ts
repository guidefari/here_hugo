import { reminderInstants, zonedTime } from "./time";
import { reminderArtwork } from "../../shared/reminder-artwork";
import { coverSet, coverUrl } from "../cover-url";

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

export function button(label: string, action: () => void, primary = false) {
  const control = element(
    "button",
    primary ? "reminder-button reminder-primary" : "reminder-button",
    label,
  );
  control.type = "button";
  control.addEventListener("click", action);
  return control;
}

export function status() {
  const node = element("p", "reminder-status");
  node.setAttribute("role", "status");
  node.setAttribute("aria-atomic", "true");
  return node;
}

export function musicLink(title: string, url: string) {
  if (!url.startsWith("https://")) {
    return element("strong", "", title);
  }
  const link = element("a", "reminder-music-link", title);
  link.href = url;
  link.target = "_blank";
  link.rel = "noreferrer";
  return link;
}

export function sleeve(value: string | null, title: string) {
  const url = coverUrl(reminderArtwork(value));
  const frame = element("span", "reminder-sleeve", Array.from(title.trim())[0] ?? "♪");
  frame.setAttribute("aria-hidden", "true");
  if (url) {
    const image = element("img");
    image.alt = "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => image.remove(), { once: true });
    image.sizes = "auto, 44px";
    image.srcset = coverSet(url) ?? "";
    image.src = url;
    frame.append(image);
  }
  return frame;
}

export function label(text: string, control: HTMLElement) {
  return element("label", "reminder-field", element("span", "", text), control);
}

export type TimeFields = {
  readonly localDateTime: string;
  readonly timeZone: string;
  readonly selected: string;
};

export function timeEditor(
  initial: TimeFields,
  listId: string,
  changed: (fields: TimeFields) => void,
) {
  const date = element("input");
  date.type = "datetime-local";
  date.required = true;
  date.value = initial.localDateTime;
  const zone = element("input");
  zone.required = true;
  zone.value = initial.timeZone;
  zone.autocomplete = "off";
  zone.spellcheck = false;
  zone.maxLength = 80;
  zone.setAttribute("list", listId);
  const options = element("datalist");
  options.id = listId;
  for (const timeZone of Intl.supportedValuesOf("timeZone")) {
    const option = element("option");
    option.value = timeZone;
    options.append(option);
  }
  const fold = element("select");
  const foldField = label("This time occurs twice. Choose which one.", fold);
  const feedback = status();

  function refresh(preferred: string) {
    const localDateTime = date.value;
    const timeZone = zone.value.trim();
    const choices = reminderInstants(localDateTime, timeZone);
    const first = choices[0];
    fold.replaceChildren();
    foldField.hidden = choices.length < 2;
    if (!foldField.hidden) {
      const placeholder = element("option", "", "Choose the first or second occurrence");
      placeholder.value = "";
      fold.append(placeholder);
      for (const [index, instant] of choices.entries()) {
        const prefix = index === 0 ? "First" : "Second";
        const option = element("option", "", `${prefix}: ${zonedTime(instant, timeZone)}`);
        option.value = instant;
        fold.append(option);
      }
      fold.value = choices.includes(preferred) ? preferred : "";
    }
    const selected = foldField.hidden ? (first ?? "") : fold.value;
    feedback.textContent =
      date.value && timeZone && choices.length === 0
        ? "This date and time doesn’t exist in that time zone. Check the zone or choose another time."
        : "";
    changed({ localDateTime, timeZone, selected });
  }

  date.addEventListener("input", () => refresh(""));
  zone.addEventListener("input", () => refresh(""));
  fold.addEventListener("change", () => refresh(fold.value));
  refresh(initial.selected);
  return element(
    "div",
    "reminder-time-fields",
    label("Date and time", date),
    label("Time zone", zone),
    options,
    foldField,
    feedback,
  );
}

export const emptyTime = (): TimeFields => ({
  localDateTime: "",
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  selected: "",
});
