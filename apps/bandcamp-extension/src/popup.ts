import type { Reply } from "./commands";
import { clock, find, keepFresh, paintTrack, send, show } from "./page";

type Listen = NonNullable<Reply["view"]["listen"]>;

function status(listen: Listen): [string, string] {
  const heard = `${clock(listen.listenedMs)} heard`;
  if (listen.skipped) {
    return ["Won’t be counted", heard];
  }
  if (listen.counted) {
    return ["Counted", heard];
  }
  return [
    heard,
    listen.countsAtMs === null ? "too short to count" : `counts at ${clock(listen.countsAtMs)}`,
  ];
}

function paintListen(listen: Listen) {
  paintTrack(listen);
  const share = (ms: number) => `${Math.min(100, (ms / listen.durationMs) * 100)}%`;
  find("heard").style.width = share(listen.listenedMs);
  find("mark").style.left = share(listen.countsAtMs ?? 0);
  show("mark", listen.countsAtMs !== null);
  const [left, right] = status(listen);
  find("status").textContent = left;
  find("detail").textContent = right;
  find("listen").classList.toggle("done", listen.counted);
  show("skip", !listen.counted && !listen.skipped);
  show("room", listen.counted);
}

const plays = (count: number) => (count === 1 ? "1 play" : `${count} plays`);

function paint({ view, failed }: Reply) {
  const { phase, enabled, waiting, refused, listen } = view;
  const connected = phase === "connected";
  find("toggle").setAttribute("aria-checked", String(enabled));
  show("toggle", phase !== "new");
  show("new", phase === "new");
  show("signed-out", enabled && phase === "signed-out");
  find("signed-out-title").textContent = waiting
    ? `Sign in again to send ${plays(waiting)}.`
    : "Sign in again.";
  show("sign-in-failed", failed);
  show("paused", !enabled);
  show("idle", enabled && connected && !listen);
  show("listen", enabled && phase !== "new" && listen !== null);
  show("waiting", enabled && connected && waiting > 0);
  find("waiting").textContent = `${plays(waiting)} waiting to send. Trying again soon.`;
  show("refused", refused > 0);
  find("refused").textContent = `${plays(refused)} couldn’t be accepted by the Listening room.`;
  if (listen) {
    paintListen(listen);
  }
}

const act = (id: string, command: Parameters<typeof send>[0]) =>
  find(id).addEventListener("click", () => {
    void send(command).then((reply) => reply && paint(reply));
  });

act("skip", "skip");
act("resume", "enable");
act("sign-in", "connect");
find("toggle").addEventListener("click", () => {
  const enabled = find("toggle").getAttribute("aria-checked") === "true";
  void send(enabled ? "disable" : "enable").then((reply) => reply && paint(reply));
});
find("open-setup").addEventListener("click", () => {
  void chrome.runtime.openOptionsPage();
});
keepFresh(paint);
