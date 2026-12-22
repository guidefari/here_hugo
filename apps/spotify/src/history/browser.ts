import { listeningLink } from "../../../../packages/spotify-api/listening";
import { atlasYears } from "../../shared/atlas";
import { loadHistory, summarize } from "./events";
import type { Play } from "./events";
import template from "./browser.html?raw";
import "./history.css";
import { remindersEnabled } from "../data";
import { icons } from "../icons";
import { historyPages } from "./virtual-pages";
import { rankName, trackCredit } from "./credit-nodes";
import { knownCreditNames, loadCreditNames } from "../credit-names-client";
import { HistorySummary } from "../../shared/history-summary";
import { Schema } from "effect";

const decodeSummary = Schema.decodeUnknownOption(HistorySummary);

async function loadSummary(signal: AbortSignal) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const response = await fetch(`/api/listening/history/summary?${new URLSearchParams({ zone })}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  }).catch(() => null);
  if (!response?.ok) {
    return null;
  }
  const decoded = decodeSummary(await response.json().catch(() => null));
  return decoded._tag === "Some" ? decoded.value : null;
}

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
function remind(title: string, kind: string, url: string | null) {
  const action = node("button");
  action.type = "button";
  action.className = "remind-action remind-icon";
  action.title = "Remind me";
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", icons.bell);
  icon.append(path);
  action.append(icon);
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
  row.append(trackCredit(track, knownCreditNames()));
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
  const results = get("#history-results");
  const cells = new Map<number, HTMLButtonElement>();
  let period = 0;
  let events: Array<Play> = [];
  let timer = 0;
  let lists = new AbortController();
  let dirty = false;
  let summary: HistorySummary | null = null;
  let live: Array<Play> = [];
  let loaded = false;
  function render() {
    if (dirty) {
      events.sort((a, b) => b.at - a.at);
      dirty = false;
    }
    const hours = value("#measure") === "Hours";
    const unit = (n: number) => (hours ? `${number(n / 3_600_000)} h` : number(n));
    const group = value("#breakdown");
    const { selected, months, artists, skips, duration, ranks, measured, targets, credits } =
      summarize(events, input.value, Number(value("#event-filter")), period, hours, group);
    const early =
      !loaded && summary !== null && !input.value.trim() && value("#event-filter") === "0";
    if (early && summary) {
      const recent = summarize(live, "", 0, period, hours, group);
      for (const [key, plays, ms] of summary.months) {
        months.set(key, (recent.months.get(key) ?? 0) + (hours ? ms : plays));
      }
    }
    const shown =
      early && summary && period === 0
        ? {
            plays: summary.plays + live.length,
            duration: summary.ms + live.reduce((sum, play) => sum + (play.ms ?? 0), 0),
            measured: summary.measured + live.filter((play) => play.ms !== null).length,
            skips: summary.skips + live.reduce((sum, play) => sum + (play.flags & 1), 0),
            artists: `${number(summary.artists)}+`,
          }
        : {
            plays: selected.length,
            duration,
            measured,
            skips,
            artists: number(artists),
          };
    get("#history-total").textContent =
      root.classList.contains("is-loading") && !events.length && !early
        ? "Counting…"
        : hours && !shown.measured
          ? "No timed plays"
          : unit(hours ? shown.duration : shown.plays);
    get("#history-summary").textContent = [
      label(period),
      `${number(shown.plays)} plays`,
      `${number(Math.round(shown.duration / 60_000))} measured minutes`,
      `${shown.artists} artists`,
      `${number(shown.skips)} marked skipped`,
    ].join(" · ");
    const max = Math.max(1, ...Array.from(months, ([key, n]) => (key > 9999 ? n : 0)));
    get("#matrix-hint").textContent =
      `Darker means more ${hours ? "hours" : "plays"}. Busiest month: ${unit(max)}. Select a year or month to filter.`;
    for (const [key, button] of cells) {
      const n = months.get(key) ?? 0;
      const text = `${label(key)}: ${unit(n)}${hours ? "" : " plays"}`;
      button.title = text;
      button.setAttribute("aria-label", text);
      button.setAttribute("aria-pressed", String(key === period));
      if (key > 9999) {
        button.style.setProperty("--strength", `${100 * Math.sqrt(n / max)}%`);
      }
    }
    lists.abort();
    lists = new AbortController();
    historyPages(
      get("#history-ranks"),
      ranks,
      ([key, n]) => {
        const row = node("div");
        row.style.setProperty("--share", `${(100 * n) / (ranks[0]?.[1] || 1)}%`);
        row.append(
          rankName(key, group, credits.get(key), knownCreditNames()),
          node("strong", unit(n)),
        );
        if (remindersEnabled) {
          row.append(
            remind(key, group.slice(0, -1).toLowerCase(), listeningLink(targets.get(key) ?? null)),
          );
        }
        return row;
      },
      hours ? "No measured listening time. Switch to Plays to count them." : "No matching plays.",
      lists.signal,
      false,
    );
    historyPages(
      get("#history-events"),
      selected,
      eventRow,
      "No matching plays. Try another month or clear filters.",
      lists.signal,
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
  function setup() {
    grid.append(node("span"), ..."JFMAMJJASOND".split("").map((s) => node("small", s)));
    const last = new Date().getFullYear();
    for (let year = Number(atlasYears[0]); year <= last; year++) {
      addCell(year, String(year));
      for (let i = 1; i <= 12; i++) {
        addCell(year * 100 + i);
      }
    }
  }
  let frame = 0;
  function scheduleRender() {
    if (frame) {
      return;
    }
    frame = window.setTimeout(() => {
      frame = 0;
      if (!signal.aborted) {
        render();
      }
    }, 450);
  }
  input.oninput = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(render, 180);
  };
  signal.addEventListener(
    "abort",
    () => {
      window.clearTimeout(timer);
      window.clearTimeout(frame);
      lists.abort();
    },
    { once: true },
  );
  for (const select of root.querySelectorAll("select")) {
    if (!select.classList.contains("atlas-mode")) {
      select.onchange = render;
    }
  }
  get("#clear-history").onclick = () => {
    input.value = "";
    get<HTMLSelectElement>("#event-filter").value = "0";
    period = 0;
    render();
  };
  function start() {
    events = [];
    live = [];
    loaded = false;
    dirty = false;
    void loadSummary(signal).then((result) => {
      if (result && !signal.aborted) {
        summary = result;
        render();
      }
    });
    results.hidden = false;
    root.classList.add("is-loading");
    status.hidden = false;
    status.textContent = `Loading history · 0 of ${atlasYears.length + 1} years`;
    render();
    void loadHistory(signal, (complete, chunk, year) => {
      if (chunk.length) {
        for (const event of chunk) {
          events.push(event);
          if (year === "live") {
            live.push(event);
          }
        }
        dirty = true;
        scheduleRender();
      }
      status.textContent = `Loading history · ${complete} of ${atlasYears.length + 1} years. Totals will grow until it finishes.`;
    })
      .then(() => {
        if (signal.aborted) {
          return;
        }
        window.clearTimeout(frame);
        frame = 0;
        loaded = true;
        status.textContent = "";
        status.hidden = true;
        root.classList.remove("is-loading");
        render();
      })
      .catch(() => {
        if (signal.aborted) {
          return;
        }
        const retry = node("button", "Try again");
        retry.onclick = start;
        status.replaceChildren("Couldn’t load the full history. Totals cover what loaded. ", retry);
        root.classList.remove("is-loading");
      });
  }
  setup();
  start();
  void loadCreditNames().then(() => {
    if (!signal.aborted) {
      render();
    }
  });
}
