import { listeningLink } from "../../../../packages/spotify-api/listening";
import { atlasYears } from "../../shared/atlas";
import { loadHistory, summarize } from "./events";
import type { Play } from "./events";
import template from "./browser.html?raw";
import "./history.css";
import { remindersEnabled } from "../data";

const numbers = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const number = (n: number) => numbers.format(n);
const dates = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium" });
const date = (at: number) => dates.format(at);
const monthsFormat = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long" });
const month = (at: Date) => monthsFormat.format(at);
const label = (period: number) =>
  period > 9999
    ? month(new Date(Math.floor(period / 100), (period % 100) - 1, 1))
    : String(period || "All years");
function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function paginate<T>(
  parent: HTMLElement,
  rows: ReadonlyArray<T>,
  render: (item: T) => HTMLElement,
  empty: string,
) {
  parent.replaceChildren();
  if (!rows.length) {
    parent.append(node("p", empty));
    return;
  }
  const more = node("button", "Show more");
  more.dataset.autoLoad = "true";
  let start = 0;
  function append() {
    more.remove();
    for (const item of rows.slice(start, start + 20)) {
      parent.append(render(item));
    }
    start += 20;
    if (start < rows.length) {
      parent.append(more);
    }
  }
  more.onclick = append;
  append();
}
function remind(title: string, kind: string, url: string | null) {
  const action = node("button", "Remind me");
  action.dataset.remind = url ?? "";
  action.dataset.kind = kind;
  action.dataset.title = title;
  action.setAttribute("aria-label", `Remind me to listen to ${title}`);
  action.setAttribute("aria-haspopup", "dialog");
  return action;
}
function eventRow({ at, track, ms, flags }: Play) {
  const row = node("article");
  const url = listeningLink(track.uri);
  const title = node("strong", track.title || "Untitled");
  const details = [date(at)];
  if (ms !== null) {
    details.push(`${number(ms / 1000)} s`);
  }
  if (flags & 1) {
    details.push("Skipped");
  }
  if (flags & 2) {
    details.push("Shuffle");
  }
  if (flags & 4) {
    details.push("Offline");
  }
  if (remindersEnabled) {
    row.append(remind(track.title, "track", url));
  }
  row.append(node("small", details.join(" · ")));
  if (url) {
    const link = node("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.append(title);
    row.append(link);
  } else {
    row.append(title);
  }
  row.append(node("p", [track.artist, track.album].filter(Boolean).join(" · ")));
  return row;
}

export function mountHistory(root: HTMLElement, signal: AbortSignal) {
  root.innerHTML = template;
  function get<T extends HTMLElement = HTMLElement>(selector: string) {
    const element = root.querySelector<T>(selector);
    if (!element) {
      throw Error(`Missing ${selector}`);
    }
    return element;
  }
  const value = (id: string) => get<HTMLSelectElement>(id).value;
  const status = get("#history-status");
  const input = get<HTMLInputElement>("input");
  const grid = get(".atlas-grid");
  const cells = new Map<number, HTMLButtonElement>();
  let period = 0;
  let events: Array<Play> = [];
  let timer = 0;
  function render() {
    if (!status.hidden) {
      return;
    }
    const hours = value("#measure") === "Hours";
    const unit = (n: number) => (hours ? `${number(n / 3_600_000)} h` : number(n));
    const group = value("#breakdown");
    const { selected, months, artists, skips, duration, ranks, measured, targets } = summarize(
      events,
      input.value,
      Number(value("#event-filter")),
      period,
      hours,
      group,
    );
    get("#history-total").textContent =
      hours && !measured ? "No timed plays" : unit(hours ? duration : selected.length);
    get("#history-summary").textContent = [
      label(period),
      `${number(selected.length)} events`,
      `${number(Math.round(duration / 60_000))} measured minutes`,
      `${number(artists)} artists`,
      `${number(skips)} marked skipped`,
    ].join(" · ");
    get("#matrix-hint").textContent =
      `Stronger blue means more ${hours ? "hours" : "events"}. Select a year or month.`;
    const max = Math.max(1, ...Array.from(months, ([key, n]) => (key > 9999 ? n : 0)));
    for (const [key, button] of cells) {
      const n = months.get(key) ?? 0;
      const text = `${label(key)}: ${unit(n)}${hours ? "" : " events"}`;
      button.title = text;
      button.setAttribute("aria-label", text);
      button.setAttribute("aria-pressed", String(key === period));
      if (key > 9999) {
        button.style.setProperty("--strength", `${100 * Math.sqrt(n / max)}%`);
      }
    }
    paginate(
      get("#history-ranks"),
      ranks,
      ([key, n]) => {
        const row = node("div");
        row.style.setProperty("--share", `${(100 * n) / (ranks[0]?.[1] || 1)}%`);
        row.append(node("span", key), node("strong", unit(n)));
        if (remindersEnabled) {
          row.append(
            remind(key, group.slice(0, -1).toLowerCase(), listeningLink(targets.get(key) ?? null)),
          );
        }
        return row;
      },
      hours ? "No measured listening time. Choose Events to count plays." : "No matching plays.",
    );
    paginate(
      get("#history-events"),
      selected,
      eventRow,
      "No matching plays. Try another month or clear filters.",
    );
  }
  function addCell(key: number, text = "") {
    const button = node("button", text);
    button.onclick = () => {
      period = period === key ? 0 : key;
      render();
    };
    cells.set(key, button);
    grid.append(button);
  }
  function setup(rows: Array<Play>) {
    if (signal.aborted) {
      return;
    }
    events = rows;
    grid.append(node("span"), ..."JFMAMJJASOND".split("").map((s) => node("small", s)));
    const last = Math.floor((events[0]?.month ?? 0) / 100);
    for (let year = Number(atlasYears[0]); year <= last; year++) {
      addCell(year, String(year));
      for (let i = 1; i <= 12; i++) {
        addCell(year * 100 + i);
      }
    }
    status.hidden = true;
    get("#history-results").hidden = false;
    render();
  }
  input.oninput = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(render, 180);
  };
  signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
  for (const select of root.querySelectorAll("select")) {
    select.onchange = render;
  }
  get("#clear-history").onclick = () => {
    input.value = "";
    get<HTMLSelectElement>("#event-filter").value = "0";
    period = 0;
    render();
  };
  function start() {
    status.textContent = "Loading history…";
    void loadHistory(signal, (n) => {
      status.textContent = `Loading history · ${n} of ${atlasYears.length + 1}`;
    })
      .then(setup)
      .catch(() => {
        if (signal.aborted) {
          return;
        }
        const retry = node("button", "Try again");
        retry.onclick = start;
        status.replaceChildren("Couldn’t load the full history. ", retry);
      });
  }
  start();
}
