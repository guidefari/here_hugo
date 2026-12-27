// PROTOTYPE, throwaway. Three listening homes, switched with ?variant=. Play and queue are fake.
import "@fontsource-variable/archivo/wdth.css";
import "../src/tokens.css";
import "./home.css";
import { Schema } from "effect";
import { ForgottenPage, ListeningPage } from "../../../packages/spotify-api/listening";
import { OnThisDayPage } from "../shared/on-this-day";
import { RecentlySavedPage } from "../shared/recently-saved";
import { NowPlaying } from "../src/data";
import { toneOf } from "../src/cover-tone";

type Item = {
  id: string;
  title: string;
  artist: string;
  why: string;
  group: string;
  short: string;
};
type Play = {
  playedAt: number;
  title: string;
  artist: string;
  album: string;
  albumRef?: { id: string };
};
type Session = { id: string; title: string; artist: string; plays: Array<Play> };
type Now = typeof NowPlaying.Type;

const variants = {
  A: "One pick at a time",
  B: "Shelves beside a timeline",
  C: "Wall of picks",
  D: "Walls beside a timeline",
} as const;
type Variant = keyof typeof variants;
const asked = new URLSearchParams(location.search).get("variant");
let variant: Variant = asked === "A" || asked === "B" || asked === "C" ? asked : "D";
let all = "";
let cursor: string | null = null;
let now: Now | null = null;
let picks: Array<Item> = [];
const sessions: Array<Session> = [];
let chosen = 0;
let open = "";
let toast = "";
let timer = 0;
let loadError = false;
let lifetime = new AbortController();
let rendering = new AbortController();

function dispose() {
  lifetime.abort();
  rendering.abort();
  clearTimeout(timer);
  tones.clear();
}

const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short" });

type Child = Node | string | null;
function el<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attrs: Record<string, string> = {},
  ...children: Array<Child>
) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, value);
  }
  node.append(...children.filter((child): child is Node | string => child !== null));
  return node;
}
function button(className: string, run: () => void, ...children: Array<Child>) {
  const node = el("button", { type: "button", class: className }, ...children);
  node.addEventListener("click", run, { signal: rendering.signal });
  return node;
}
function say(message: string) {
  toast = message;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    toast = "";
    render();
  }, 1600);
  render();
}
const tones = new Map<string, { ground: ReadonlyArray<number>; ink: ReadonlyArray<number> }>();
function paint(target: HTMLElement, image: HTMLImageElement) {
  const apply = () => {
    let tone = tones.get(image.src);
    if (!tone) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      const context = canvas.getContext("2d");
      if (!context) {
        return;
      }
      try {
        context.drawImage(image, 0, 0, 32, 32);
        tone = toneOf(context.getImageData(0, 0, 32, 32).data);
      } catch {
        return;
      }
      if (tones.size >= 64) {
        const oldest = tones.keys().next().value;
        if (oldest !== undefined) {
          tones.delete(oldest);
        }
      }
      tones.set(image.src, tone);
    }
    target.style.setProperty("--tone", `rgb(${tone.ground.join(" ")})`);
    target.style.setProperty("--tone-ink", `rgb(${tone.ink.join(" ")})`);
  };
  if (image.complete && image.naturalWidth) {
    apply();
  } else {
    image.addEventListener("load", apply, { once: true, signal: rendering.signal });
  }
}
const art = (src: string | null, cors = true) => {
  const image = el("img", {
    alt: "",
    loading: "lazy",
  });
  if (cors && src?.startsWith("https://i.scdn.co/")) {
    image.crossOrigin = "anonymous";
  }
  if (src !== null) {
    image.src = src;
  }
  return image;
};
const cover = (id: string, size = 300) =>
  art(`https://music.guidefari.com/api/covers/spotify/album/${id}?size=${size}`, false);

const actions = (title: string) =>
  el(
    "div",
    { class: "actions" },
    button("btn solid", () => say(`Playing ${title}`), "Play"),
    button("btn", () => say(`Queued ${title}`), "Add to queue"),
  );

function hero() {
  const track = now?.track;
  if (!track) {
    const text = loadError ? "Listening data unavailable" : "Loading…";
    return el("header", { class: "hero" }, el("p", {}, text));
  }
  const image = art(track.artwork);
  const node = el(
    "header",
    { class: "hero" },
    image,
    el(
      "div",
      {},
      el(
        "div",
        { class: "state" },
        now?.state === "playing" ? "Now playing on Spotify" : "Last played",
      ),
      el("h1", {}, track.title),
      el("p", {}, el("strong", {}, track.artist)),
      el("p", {}, track.album),
      actions(track.album),
    ),
  );
  paint(node, image);
  return node;
}

const card = (item: Item) =>
  el(
    "div",
    { class: "card" },
    button("", () => say(`Playing ${item.title}`), cover(item.id)),
    el("strong", { class: "clip" }, item.title),
    el("span", { class: "muted clip" }, item.artist),
  );

function journal() {
  let last = "";
  const rows: Array<Node> = [];
  for (const [index, session] of sessions.entries()) {
    const first = session.plays[0];
    if (!first) {
      continue;
    }
    const label = day.format(first.playedAt);
    if (label !== last) {
      rows.push(el("li", { class: "day" }, label));
    }
    last = label;
    const key = `${index}`;
    const count = session.plays.length;
    rows.push(
      el(
        "li",
        {},
        button(
          "session",
          () => {
            open = open === key ? "" : key;
            render();
          },
          cover(session.id),
          el(
            "span",
            {},
            el("strong", { class: "clip" }, count > 1 ? session.title : first.title),
            el(
              "span",
              { class: "muted clip" },
              count > 1 ? `${session.artist} · ${count} songs` : session.artist,
            ),
          ),
          el("time", {}, clock.format(first.playedAt)),
        ),
        open === key
          ? el(
              "ol",
              { class: "songs" },
              ...session.plays.map((play) =>
                el("li", {}, `${clock.format(play.playedAt)}  ${play.title}`),
              ),
            )
          : null,
      ),
    );
  }
  return el("ol", { class: "sessions" }, ...rows);
}

function overlay(item: Item, big: boolean) {
  return el(
    "div",
    { class: big ? "tile big" : "tile" },
    button("", () => say(`Playing ${item.title}`), cover(item.id, big ? 640 : 300)),
    el(
      "div",
      { class: "label" },
      el("strong", { class: "clip" }, item.title),
      el("span", { class: "clip" }, big ? item.why : item.short),
    ),
    button("queue", () => say(`Queued ${item.title}`), "+"),
  );
}

function see(group: string) {
  all = group;
  render();
  document.querySelector("main")?.scrollIntoView();
}

const picksFor = (group: string) => picks.filter((pick) => pick.group === group);

function walls() {
  const main = all
    ? el(
        "section",
        {},
        button("btn back", () => see(""), "← Back"),
        el("h2", {}, `${all} · ${picksFor(all).length}`),
        el(
          "div",
          { class: "full" },
          ...picksFor(all).map((item) =>
            el("div", {}, overlay(item, false), el("span", { class: "muted clip" }, item.artist)),
          ),
        ),
      )
    : el(
        "div",
        {},
        ...groups().map((group) =>
          el(
            "section",
            {},
            el(
              "div",
              { class: "group-head" },
              el("h2", {}, group),
              button("btn", () => see(group), `See all ${picksFor(group).length}`),
            ),
            el(
              "div",
              { class: "wall" },
              ...picksFor(group)
                .slice(0, 7)
                .map((item, index) => overlay(item, index === 0)),
            ),
          ),
        ),
      );
  const rail = el(
    "section",
    { class: "rail" },
    el("h2", {}, "Just played"),
    journal(),
    cursor
      ? button(
          "btn",
          () => {
            earlier().catch(showLoadError);
          },
          "Show earlier",
        )
      : null,
  );
  return el("div", { class: "split" }, main, rail);
}

function addPlays(plays: ReadonlyArray<Play>) {
  for (const play of plays) {
    const id = play.albumRef?.id;
    if (!id) {
      continue;
    }
    const last = sessions.at(-1);
    if (last?.id === id) {
      last.plays.push(play);
    } else {
      sessions.push({ id, title: play.album, artist: play.artist, plays: [play] });
    }
  }
}

async function earlier() {
  if (!cursor) {
    return;
  }
  const after = cursor;
  cursor = null;
  const page = await read(
    `/api/listening?cursor=${encodeURIComponent(after)}`,
    Schema.decodeUnknownSync(ListeningPage),
  );
  addPlays(page.recent);
  cursor = page.nextCursor;
  render();
}

const groups = () => [...new Set(picks.map((pick) => pick.group))];

function body() {
  if (!picks.length) {
    return el("p", {}, loadError ? "Could not load picks. Reload to try again." : "Loading picks…");
  }
  if (variant === "A") {
    const pick = picks[chosen % picks.length];
    if (!pick) {
      return el("p", {}, "No picks");
    }
    const image = cover(pick.id, 640);
    const feature = el(
      "div",
      { class: "pick" },
      image,
      el(
        "div",
        {},
        el("p", { class: "why" }, pick.why),
        el("h3", {}, pick.title),
        el("p", {}, pick.artist),
        actions(pick.title),
      ),
    );
    feature.style.setProperty("--backdrop", `url("${image.src}")`);
    return el(
      "div",
      {},
      el(
        "section",
        {},
        el("h2", {}, "Play this next"),
        feature,
        el(
          "div",
          { class: "strip" },
          ...picks.map((item, index) => {
            const thumb = button(
              "",
              () => {
                chosen = index;
                render();
              },
              cover(item.id),
            );
            thumb.setAttribute("aria-label", item.title);
            thumb.setAttribute("aria-pressed", String(index === chosen));
            return thumb;
          }),
        ),
      ),
      el("section", {}, el("h2", {}, "Just played"), journal()),
    );
  }
  if (variant === "D") {
    return walls();
  }
  if (variant === "B") {
    return el(
      "div",
      { class: "split" },
      el(
        "div",
        {},
        ...groups().map((group) =>
          el(
            "section",
            {},
            el("h2", {}, group),
            el("div", { class: "row" }, ...picks.filter((pick) => pick.group === group).map(card)),
          ),
        ),
      ),
      el("section", { class: "rail" }, el("h2", {}, "Just played"), journal()),
    );
  }
  return el(
    "div",
    {},
    el(
      "section",
      {},
      el("h2", {}, "Worth another spin"),
      el(
        "div",
        { class: "mosaic" },
        ...picks.map((item, index) =>
          el(
            "div",
            { class: index % 7 === 0 ? "tile big" : "tile" },
            button(
              "",
              () => say(`Playing ${item.title}`),
              cover(item.id, index % 7 === 0 ? 640 : 300),
            ),
            el(
              "div",
              { class: "label" },
              el("strong", { class: "clip" }, item.title),
              el("span", { class: "clip" }, item.why),
            ),
          ),
        ),
      ),
    ),
    el("section", {}, el("h2", {}, "Just played"), journal()),
  );
}

function render() {
  const app = document.getElementById("app");
  if (!app) {
    return;
  }
  rendering.abort();
  rendering = new AbortController();
  const strip = document.querySelector(".strip")?.scrollLeft ?? 0;
  const step = (by: number) => {
    const keys: Array<Variant> = ["A", "B", "C", "D"];
    variant = keys[(keys.indexOf(variant) + by + 4) % 4] ?? "D";
    all = "";
    history.replaceState(null, "", `?variant=${variant}`);
    render();
  };
  app.replaceChildren(
    hero(),
    el("main", {}, body()),
    el(
      "footer",
      { class: "bar" },
      now?.track ? art(now.track.artwork) : null,
      el(
        "div",
        {},
        el("strong", { class: "clip" }, now?.track?.title ?? ""),
        el("span", { class: "muted clip" }, now?.track?.artist ?? ""),
      ),
    ),
    ...(toast ? [el("div", { class: "toast", role: "status" }, toast)] : []),
    el(
      "div",
      { class: "switch" },
      button("", () => step(-1), "‹"),
      `${variant}: ${variants[variant]}`,
      button("", () => step(1), "›"),
    ),
  );
  const next = app.querySelector(".strip");
  if (next) {
    next.scrollLeft = strip;
  }
}

const read = async <Value>(path: string, decode: (input: unknown) => Value) => {
  const response = await fetch(path, {
    signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(10_000)]),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Listening data unavailable");
  }
  return decode(await response.json());
};

async function load() {
  render();
  now = await read("/api/now-playing", Schema.decodeUnknownSync(NowPlaying));
  render();
  const listening = await read("/api/listening", Schema.decodeUnknownSync(ListeningPage));
  addPlays(listening.recent);
  cursor = listening.nextCursor;
  render();
  const [forgotten, then, saved] = await Promise.all([
    read("/api/listening/forgotten?list=all", Schema.decodeUnknownSync(ForgottenPage)),
    read(
      `/api/listening/on-this-day?day=${new Date().toISOString().slice(0, 10)}&zone=${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
      Schema.decodeUnknownSync(OnThisDayPage),
    ),
    read("/api/listening/recently-saved", Schema.decodeUnknownSync(RecentlySavedPage)),
  ]);
  type Album = {
    title: string;
    detail?: string;
    artist?: string;
    plays?: number;
    last?: number;
    playsSince?: number | null;
    albumRef?: { id: string };
  };
  const short = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });
  const from = (
    albums: ReadonlyArray<Album>,
    group: string,
    why: (album: Album) => string,
    brief: (album: Album) => string,
  ) =>
    albums.flatMap((album) =>
      album.albumRef
        ? [
            {
              id: album.albumRef.id,
              title: album.title,
              artist: album.artist ?? album.detail ?? "",
              why: why(album),
              short: brief(album),
              group,
            },
          ]
        : [],
    );
  const year = then.years[0];
  picks = [
    from(
      forgotten?.albums ?? [],
      "You used to love these",
      (album) =>
        `${album.plays} plays, then quiet since ${album.last === undefined ? "an unknown date" : month.format(album.last)}`,
      (album) =>
        `${album.plays} plays · ${album.last === undefined ? "" : short.format(album.last)}`,
    ),
    from(
      year?.albums ?? [],
      `On this day in ${year?.year ?? "the past"}`,
      (album) => `You played it ${album.plays} times on this day in ${year?.year}`,
      (album) => `${album.plays} plays that day`,
    ),
    from(
      (saved?.albums ?? []).filter((album: Album) => (album.playsSince ?? 9) < 3),
      "Saved but barely played",
      () => "Saved recently, barely played",
      (album) => `${album.playsSince ?? 0} plays since saving`,
    ),
  ].flat();
  render();
}

function showLoadError() {
  if (!lifetime.signal.aborted) {
    loadError = true;
    render();
  }
}

window.addEventListener("pagehide", dispose);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    lifetime = new AbortController();
    sessions.length = 0;
    loadError = false;
    load().catch(showLoadError);
  }
});
await load().catch(showLoadError);
