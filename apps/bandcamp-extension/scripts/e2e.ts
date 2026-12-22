import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import puppeteer from "puppeteer-core";
import type { Page } from "puppeteer-core";
import {
  bandcampAccessIssuer,
  bandcampConnectPath,
  BandcampNowPlaying,
  BandcampPlay,
  bandcampExtensionCallback,
} from "../../../packages/spotify-api/bandcamp";
import { bandcampConnect } from "../../spotify/worker/bandcamp-connect";

declare global {
  interface Window {
    audio: HTMLAudioElement;
  }
}

const [extension = "dist", shots = ""] = process.argv.slice(2);
const executablePath = process.env.BROWSER ?? "/Applications/Helium.app/Contents/MacOS/Helium";
const port = 4597;
const origin = `http://127.0.0.1:${port}`;
const trackId = "3899650420";
const extensionId = new URL(bandcampExtensionCallback).hostname.split(".")[0];

let failures = 0;
const check = (name: string, passed: boolean) => {
  console.log(`${passed ? "ok  " : "FAIL"} ${name}`);
  failures += passed ? 0 : 1;
};
async function until(name: string, test: () => boolean | Promise<boolean>, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await test()) {
      return check(name, true);
    }
    await Bun.sleep(200);
  }
  return check(name, false);
}

const plays: Array<BandcampPlay> = [];
const announced: Array<BandcampNowPlaying> = [];
const grants: Array<string> = [];
const strays: Array<string> = [];
let signedOut = false;
let offline = false;
let accepted = "";
let challenge = "";

function issue(kind: string) {
  grants.push(kind);
  accepted = `access-${grants.length}`;
  return Response.json({
    access_token: accepted,
    refresh_token: `refresh-${grants.length}`,
    token_type: "bearer",
    expires_in: 32,
  });
}

async function token(request: Request) {
  const form = new URLSearchParams(await request.text());
  if (form.get("grant_type") === "refresh_token") {
    return signedOut || form.get("refresh_token") !== `refresh-${grants.length}`
      ? Response.json({ error: "invalid_grant" }, { status: 400 })
      : issue("refresh");
  }
  const digest = new Bun.CryptoHasher("sha256").update(form.get("code_verifier") ?? "");
  return digest.digest("base64url") === challenge
    ? issue("code")
    : Response.json({ error: "invalid_grant" }, { status: 400 });
}

const server = Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (request.headers.has("traceparent") || request.headers.has("cookie")) {
      strays.push(url.pathname);
    }
    if (offline) {
      return new Response(null, { status: 503 });
    }
    switch (url.pathname) {
      case "/cdn-cgi/access/oauth/authorization": {
        challenge = url.searchParams.get("code_challenge") ?? "";
        signedOut = false;
        const back = new URL(url.searchParams.get("redirect_uri") ?? "");
        back.search = new URLSearchParams({
          code: "code",
          state: url.searchParams.get("state") ?? "",
        }).toString();
        return Response.redirect(back.href, 302);
      }
      case "/cdn-cgi/access/oauth/token":
        return request.headers.has("origin")
          ? Response.json({ error: "invalid_client" }, { status: 401 })
          : token(request);
      case bandcampConnectPath:
        return bandcampConnect(request, (input, init) =>
          fetch(input.replace(bandcampAccessIssuer, origin), init),
        );
      case "/api/bandcamp":
      case "/api/bandcamp/now-playing":
      case "/api/bandcamp/plays": {
        if (request.headers.get("Authorization") !== `Bearer ${accepted}`) {
          return new Response(null, { status: 401 });
        }
        if (url.pathname.endsWith("/plays")) {
          plays.push(Schema.decodeUnknownSync(BandcampPlay)(await request.json()));
        }
        if (url.pathname.endsWith("/now-playing")) {
          announced.push(Schema.decodeUnknownSync(BandcampNowPlaying)(await request.json()));
        }
        return Response.json({ status: "ready" });
      }
      default:
        return new Response(null, { status: 404 });
    }
  },
});

function silence(seconds: number) {
  const rate = 8000;
  const bytes = Buffer.alloc(44 + rate * seconds, 128);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(36 + rate * seconds, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate, 28);
  bytes.writeUInt16LE(1, 32);
  bytes.writeUInt16LE(8, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(rate * seconds, 40);
  return bytes;
}

const profile = await mkdtemp(join(tmpdir(), "bandcamp-e2e-"));
const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  userDataDir: profile,
  enableExtensions: [extension],
  args: [
    "--mute-audio",
    "--autoplay-policy=no-user-gesture-required",
    "--disable-features=LocalNetworkAccessChecks",
  ],
});

const press = (page: Page, selector: string) =>
  page.$eval(selector, (element) => element.dispatchEvent(new MouseEvent("click")));
const text = (page: Page, selector: string) =>
  page.$eval(selector, (element) => (element.checkVisibility() ? element.textContent : ""));
const shoot = async (page: Page, name: string) => {
  if (shots) {
    await page.bringToFront();
    await page.screenshot({ path: join(shots, `${name}.png`) });
  }
};

async function player(attached: boolean) {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    const url = request.url();
    if (url.startsWith("https://bandcamp.com/e2e")) {
      void request.respond({ contentType: "text/html", body: "<!doctype html><title>e2e</title>" });
    } else if (url.includes("/stream/")) {
      void request.respond({ contentType: "audio/wav", body: silence(34) });
    } else {
      void request.continue();
    }
  });
  await page.goto("https://bandcamp.com/e2e");
  await page.evaluate(
    (source, inPage) => {
      const audio = new Audio(source);
      Object.assign(window, { audio });
      if (inPage) {
        document.body.append(audio);
      }
    },
    `https://t4.bcbits.com/stream/e2e/mp3-128/${trackId}?p=0`,
    attached,
  );
  const act = (action: "play" | "pause" | "skip" | "close") =>
    page.evaluate(async (what) => {
      const { audio } = window;
      if (what === "play") {
        await audio.play();
      } else if (what === "pause") {
        audio.pause();
      } else {
        audio.currentTime += 12;
      }
    }, action);
  return { page, act };
}

try {
  const settings = await browser.newPage();
  await settings.goto("chrome://extensions");
  await settings.evaluate(
    `chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true })`,
  );
  await settings.close();

  const setup = await browser.newPage();
  await setup.setViewport({ width: 900, height: 760 });
  await setup.goto(`chrome-extension://${extensionId}/setup.html`);
  await until("the setup page asks for a sign-in", async () =>
    (await text(setup, "#connect h1")).startsWith("Count what you play"),
  );
  await shoot(setup, "setup-connect");

  await press(setup, "#sign-in");
  await until("signing in returns to the extension", async () =>
    (await text(setup, "#test h1")).startsWith("Connected"),
  );
  await shoot(setup, "setup-test");

  let popup = await browser.newPage();
  await popup.setViewport({ width: 320, height: 330 });
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);

  const first = await player(false);
  await first.act("play");
  await until("a hidden player proves the connection", async () =>
    (await text(setup, "#done h1")).startsWith("It works"),
  );
  await until("the track is named", async () => (await text(popup, "#artist")) === "Art Feynman");
  await shoot(setup, "setup-done");
  await popup.bringToFront();
  await Bun.sleep(1500);
  await shoot(popup, "popup-listening");

  await until("the site is told what is playing", () => {
    const [shown] = announced;
    return shown?.state === "playing" && shown.track.trackId === trackId;
  });
  await Bun.sleep(4000);
  check("it is told once, not every few seconds", announced.length === 1);

  await first.act("skip");
  await Bun.sleep(3000);
  check("skipping ahead does not count", plays.length === 0);
  await first.act("pause");
  await until("a pause clears it from the site", () => announced.at(-1)?.state === "stopped");
  check("pausing does not count", plays.length === 0);
  await first.page.evaluate(() => {
    const { audio } = window;
    audio.currentTime = 0;
  });
  await first.act("play");
  const newer = await player(false);
  await until("playing again shows it again", () => announced.at(-1)?.state === "playing");
  await newer.act("play");
  await until("a newer tab takes over", () => announced.length === 4);
  await Bun.sleep(4000);
  check("two tabs playing do not fight over it", announced.length === 4);
  await newer.page.close();
  await until("closing that tab returns to the other", () => announced.length === 6);
  await until("half the track counts once", () => plays.length === 1, 30_000);
  check("the pass was renewed quietly", grants.includes("refresh"));
  const [counted] = plays;
  check(
    "the play has the right track and time",
    counted?.trackId === trackId &&
      counted.durationMs === 34_000 &&
      counted.listenedMs >= 17_000 &&
      counted.listenedMs < 18_500 &&
      counted.url === "https://artfeynman.bandcamp.com/track/the-shape-youre-in",
  );
  check("the play names the label", counted?.label?.name === "Western Vinyl");
  await until(
    "the popup says it counted",
    async () => (await text(popup, "#status")) === "Counted",
  );
  await shoot(popup, "popup-counted");
  await until("the final time is sent for the same play", () => plays.length === 2, 40_000);
  check(
    "the update belongs to the same play",
    plays[1]?.startedAt === counted?.startedAt && (plays[1]?.listenedMs ?? 0) > 30_000,
  );

  await first.act("play");
  await Bun.sleep(4000);
  await press(popup, "#skip");
  await until("a skipped play says so", async () =>
    (await text(popup, "#status")).startsWith("Won"),
  );
  await until(
    "a skipped play leaves the site at once",
    () => announced.at(-1)?.state === "stopped",
  );
  const afterSkip = announced.length;
  await Bun.sleep(16_000);
  check("a skipped play stays off the site", announced.length === afterSkip);
  check("a skipped play is never sent", plays.length === 2);
  await first.page.close();

  offline = true;
  const second = await player(true);
  await second.act("play");
  await until(
    "an unsent play waits in the browser",
    async () => (await text(popup, "#waiting")).startsWith("1 play waiting"),
    30_000,
  );
  offline = false;
  signedOut = true;
  await Bun.sleep(3000);
  await second.act("pause");
  await until("an expired sign-in asks again and keeps the play", async () =>
    (await text(popup, "#signed-out-title")).includes("1 play"),
  );
  await shoot(popup, "popup-signed-out");
  await press(popup, "#sign-in");
  await until("signing in again sends the waiting play", () => plays.length === 3);

  const open = await player(true);
  await Bun.write(join(extension, "build.txt"), "next");
  const worker = await browser.waitForTarget((target) => target.type() === "service_worker");
  await (
    await worker.worker()
  )?.evaluate(() => chrome.alarms.create("send-waiting-plays", { when: Date.now() }));
  await until("a new build restarts the extension", () => popup.isClosed(), 60_000);
  await Bun.sleep(3000);
  popup = await browser.newPage();
  await popup.setViewport({ width: 320, height: 330 });
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await open.act("play");
  await until(
    "a tab opened before the update still reports",
    async () => (await text(popup, "#artist")) === "Art Feynman",
  );
  await open.page.close();
  await until("closing it clears the site", () => announced.at(-1)?.state === "stopped");

  await press(popup, "#toggle");
  await until("pausing shows it is off", async () =>
    (await text(popup, "#paused h1")).startsWith("Not keeping"),
  );
  await shoot(popup, "popup-paused");
  const third = await player(true);
  const whileOff = announced.length;
  await third.act("play");
  await Bun.sleep(19_000);
  await press(popup, "#resume");
  await Bun.sleep(5000);
  check("nothing played while off is sent, even after turning it on", plays.length === 3);
  check("nothing is shown while off", announced.length === whileOff);
  check("requests carry no cookies or trace headers", strays.length === 0);
} finally {
  await browser.close();
  await server.stop(true);
  await rm(profile, { recursive: true, force: true });
}
console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
