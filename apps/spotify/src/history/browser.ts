import { Schema } from "effect";
import { listeningLink } from "../../../../packages/spotify-api/listening";
import { atlasYears } from "../../shared/atlas";
import { HistoryQueryResponse } from "../../shared/history-query";
import type { HistoryEvent, HistoryRank } from "../../shared/history-query";
import template from "./browser.html?raw";
import "./history.css";
import { remindersEnabled } from "../data";
import { icons } from "../icons";
import { rankName, trackCredit } from "./credit-nodes";
import { knownCreditNames, loadCreditNames } from "../credit-names-client";

const decodeQuery = Schema.decodeUnknownOption(HistoryQueryResponse);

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

function eventRow({ at, track, ms, flags }: HistoryEvent) {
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

function appendMoreButton(
  parent: HTMLElement,
  remaining: number,
  auto: boolean,
  requestSignal: AbortSignal,
  onLoad: () => Promise<HTMLElement | null>,
) {
  if (remaining <= 0) {
    return;
  }
  const more = node("button", `Show more (${number(remaining)} left)`);
  more.type = "button";
  more.className = "history-more";
  more.dataset.autoLoad = String(auto);
  more.onclick = async () => {
    if (requestSignal.aborted || !parent.contains(more)) {
      return;
    }
    const focused = more === document.activeElement;
    more.disabled = true;
    more.textContent = "Loading…";
    try {
      const next = await onLoad();
      if (requestSignal.aborted) {
        return;
      }
      more.remove();
      if (focused) {
        next?.querySelector<HTMLElement>("a,button")?.focus({ preventScroll: true });
      }
    } catch {
      if (!requestSignal.aborted) {
        more.disabled = false;
        more.textContent = "Try again";
      }
    }
  };
  parent.append(more);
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
  const ranksContainer = get("#history-ranks");
  const eventsContainer = get("#history-events");
  const cells = new Map<number, HTMLButtonElement>();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let period = 0;
  let timer = 0;
  let active = new AbortController();
  let lastData: HistoryQueryResponse | null = null;
  let topRankValue = 1;

  function queryParams(extra?: {
    offset?: number;
    rankOffset?: number;
    slice?: "events" | "ranks";
  }) {
    const params = new URLSearchParams({
      zone,
      period: String(period),
      q: input.value.trim(),
      flag: value("#event-filter"),
      measure: value("#measure"),
      breakdown: value("#breakdown"),
    });
    if (extra?.offset) {
      params.set("offset", String(extra.offset));
    }
    if (extra?.rankOffset) {
      params.set("rankOffset", String(extra.rankOffset));
    }
    if (extra?.slice) {
      params.set("slice", extra.slice);
    }
    return params;
  }

  async function fetchSlice(
    requestSignal: AbortSignal,
    extra?: { offset?: number; rankOffset?: number; slice?: "events" | "ranks" },
  ) {
    const response = await fetch(`/api/listening/history/query?${queryParams(extra)}`, {
      signal: AbortSignal.any([requestSignal, AbortSignal.timeout(25_000)]),
    });
    if (!response.ok) {
      throw Error("History unavailable");
    }
    const decoded = decodeQuery(await response.json());
    if (decoded._tag === "None") {
      throw Error("Invalid history response");
    }
    return decoded.value;
  }

  function rankRow(rank: HistoryRank, group: string, unit: (n: number) => string) {
    const row = node("div");
    row.style.setProperty("--share", `${(100 * rank.value) / (topRankValue || 1)}%`);
    row.append(
      rankName(rank.key, group, rank.credit, knownCreditNames()),
      node("strong", unit(rank.value)),
    );
    if (remindersEnabled) {
      row.append(remind(rank.key, group.slice(0, -1).toLowerCase(), listeningLink(rank.target)));
    }
    return row;
  }

  function renderRanks(
    ranks: ReadonlyArray<HistoryRank>,
    totalRanks: number,
    nextRankOffset: number | null,
    hours: boolean,
    group: string,
    unit: (n: number) => string,
    requestSignal: AbortSignal,
    append: boolean,
  ) {
    if (!append) {
      ranksContainer.replaceChildren();
      topRankValue = ranks[0]?.value || 1;
      if (!ranks.length) {
        const empty = node(
          "p",
          hours
            ? "No measured listening time. Switch to Plays to count them."
            : "No matching plays.",
        );
        empty.className = "history-empty";
        ranksContainer.append(empty);
        return null;
      }
    }
    const page = node("section");
    page.className = "history-page";
    page.replaceChildren(...ranks.map((rank) => rankRow(rank, group, unit)));
    ranksContainer.append(page);
    if (nextRankOffset !== null) {
      appendMoreButton(
        ranksContainer,
        totalRanks - nextRankOffset,
        false,
        requestSignal,
        async () => {
          const more = await fetchSlice(requestSignal, {
            rankOffset: nextRankOffset,
            slice: "ranks",
          });
          return renderRanks(
            more.ranks,
            more.totalRanks,
            more.nextRankOffset,
            hours,
            group,
            unit,
            requestSignal,
            true,
          );
        },
      );
    }
    return page;
  }

  function renderEvents(
    events: ReadonlyArray<HistoryEvent>,
    totalEvents: number,
    nextOffset: number | null,
    requestSignal: AbortSignal,
    append: boolean,
  ) {
    if (!append) {
      eventsContainer.replaceChildren();
      if (!events.length) {
        const empty = node("p", "No matching plays. Try another month or clear filters.");
        empty.className = "history-empty";
        eventsContainer.append(empty);
        return null;
      }
    }
    const page = node("section");
    page.className = "history-page";
    page.replaceChildren(...events.map(eventRow));
    eventsContainer.append(page);
    if (nextOffset !== null) {
      appendMoreButton(eventsContainer, totalEvents - nextOffset, true, requestSignal, async () => {
        const more = await fetchSlice(requestSignal, { offset: nextOffset, slice: "events" });
        return renderEvents(more.events, more.totalEvents, more.nextOffset, requestSignal, true);
      });
    }
    return page;
  }

  function paint(data: HistoryQueryResponse, requestSignal: AbortSignal) {
    lastData = data;
    const hours = value("#measure") === "Hours";
    const unit = (n: number) => (hours ? `${number(n / 3_600_000)} h` : number(n));
    const group = value("#breakdown");
    const months = new Map(data.months);

    get("#history-total").textContent =
      hours && !data.measured ? "No timed plays" : unit(hours ? data.ms : data.plays);
    get("#history-summary").textContent = [
      label(period),
      `${number(data.plays)} plays`,
      `${number(Math.round(data.ms / 60_000))} measured minutes`,
      `${number(data.artists)} artists`,
      `${number(data.skips)} marked skipped`,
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

    renderRanks(
      data.ranks,
      data.totalRanks,
      data.nextRankOffset,
      hours,
      group,
      unit,
      requestSignal,
      false,
    );
    renderEvents(data.events, data.totalEvents, data.nextOffset, requestSignal, false);
  }

  function load() {
    active.abort();
    active = new AbortController();
    const requestSignal = AbortSignal.any([signal, active.signal]);
    results.hidden = false;
    root.classList.add("is-loading");
    status.hidden = false;
    status.textContent = "Loading history…";
    if (!lastData) {
      get("#history-total").textContent = "Counting…";
    }
    void fetchSlice(requestSignal)
      .then((data) => {
        if (requestSignal.aborted) {
          return;
        }
        status.textContent = "";
        status.hidden = true;
        root.classList.remove("is-loading");
        paint(data, requestSignal);
      })
      .catch(() => {
        if (requestSignal.aborted) {
          return;
        }
        const retry = node("button", "Try again");
        retry.onclick = load;
        status.replaceChildren("Couldn’t load listening history. ", retry);
        root.classList.remove("is-loading");
      });
  }

  function addCell(key: number, text = "") {
    const button = node("button", text);
    button.onclick = () => {
      period = period === key ? 0 : key;
      load();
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

  input.oninput = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(load, 220);
  };
  signal.addEventListener(
    "abort",
    () => {
      window.clearTimeout(timer);
      active.abort();
    },
    { once: true },
  );
  for (const select of root.querySelectorAll("select")) {
    if (!select.classList.contains("atlas-mode")) {
      select.onchange = load;
    }
  }
  get("#clear-history").onclick = () => {
    input.value = "";
    get<HTMLSelectElement>("#event-filter").value = "0";
    period = 0;
    load();
  };

  setup();
  load();
  void loadCreditNames().then(() => {
    if (!signal.aborted && lastData) {
      paint(lastData, AbortSignal.any([signal, active.signal]));
    }
  });
}
