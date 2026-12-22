import { Option, Schema } from "effect";

const Entry = Schema.Struct({ depth: Schema.Int });
const decodeEntry = Schema.decodeUnknownOption(Entry);
const Positions = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Finite));
const decodePositions = Schema.decodeUnknownOption(Positions);

const storageKey = "scroll-positions";
const steadyFrames = 20;
const patienceMs = 6000;
const takeovers = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

let returning = false;
export const isReturning = () => returning;

function readPositions(view: Window) {
  try {
    return decodePositions(view.sessionStorage.getItem(storageKey));
  } catch {
    return Option.none();
  }
}

export function watchScroll(view: Window) {
  const positions = new Map(Object.entries(Option.getOrElse(readPositions(view), () => ({}))));
  let frame = 0;
  const settle = () => {
    returning = false;
    view.cancelAnimationFrame(frame);
    for (const name of takeovers) {
      view.removeEventListener(name, settle);
    }
  };
  const restore = (top: number) => {
    settle();
    returning = true;
    for (const name of takeovers) {
      view.addEventListener(name, settle, { passive: true });
    }
    const giveUp = view.performance.now() + patienceMs;
    let steady = 0;
    const hold = () => {
      const reach = view.document.documentElement.scrollHeight - view.innerHeight;
      if (reach >= top) {
        view.scrollTo({ top, behavior: "instant" });
        steady += 1;
      } else {
        steady = 0;
      }
      if (steady >= steadyFrames || view.performance.now() > giveUp) {
        settle();
      } else {
        frame = view.requestAnimationFrame(hold);
      }
    };
    frame = view.requestAnimationFrame(hold);
  };
  const start = decodeEntry(view.history.state);
  let depth = Option.isSome(start) ? start.value.depth : 0;
  const moved = (event: PopStateEvent) => {
    if (!returning) {
      positions.set(String(depth), view.scrollY);
    }
    const known = decodeEntry(event.state);
    if (Option.isNone(known)) {
      settle();
      depth += 1;
      return;
    }
    depth = known.value.depth;
    restore(positions.get(String(depth)) ?? 0);
  };
  const left = () => {
    positions.set(String(depth), view.scrollY);
    try {
      view.sessionStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(positions)));
    } catch {
      return;
    }
  };
  view.history.scrollRestoration = "manual";
  const saved = positions.get(String(depth));
  if (Option.isSome(start) && saved) {
    restore(saved);
  }
  view.addEventListener("popstate", moved);
  view.addEventListener("pagehide", left);
  return () => {
    settle();
    view.removeEventListener("popstate", moved);
    view.removeEventListener("pagehide", left);
  };
}
