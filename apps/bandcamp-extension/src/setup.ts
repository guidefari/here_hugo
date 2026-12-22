import type { Reply } from "./commands";
import { find, keepFresh, paintTrack, send, show } from "./page";

let connecting = false;

function paint({ view }: Reply) {
  const connected = view.phase === "connected";
  show("connect", !connected);
  show("test", connected && !view.tested);
  show("done", connected && view.tested);
  const heard = connected && view.listen !== null;
  show("track", heard);
  find("heard-it").classList.toggle("yes", heard);
  if (view.listen) {
    paintTrack(view.listen);
  }
}

async function connect() {
  if (connecting) {
    return;
  }
  connecting = true;
  find("sign-in").textContent = "Waiting for Cloudflare…";
  show("failed", false);
  const reply = await send("connect").catch(() => null);
  connecting = false;
  find("sign-in").textContent = "Sign in with Cloudflare";
  show("failed", reply?.failed !== false);
  if (reply) {
    paint(reply);
  }
}

find("sign-in").addEventListener("click", () => void connect());
keepFresh(paint);
