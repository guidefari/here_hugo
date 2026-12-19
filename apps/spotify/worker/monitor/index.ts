import { EmailMessage } from "cloudflare:email";
import { Effect } from "effect";
import type { KVNamespace, SendEmail } from "@cloudflare/workers-types";
import { check, probe } from "./check";

const from = "uptime@guidefari.com";
const subjects = {
  online: "Listening room monitoring is active",
  down: "Listening room failed two checks",
  recovered: "Listening room has recovered",
};
export default {
  async scheduled(
    event: { scheduledTime: number },
    env: { STATE: KVNamespace; MAIL: SendEmail; RECIPIENT: string },
  ) {
    const [site, history] = await Promise.all([probe("/", fetch), probe("/api/health", fetch)]);
    await Effect.runPromise(
      Effect.logInfo("Listening room checks", {
        site,
        history,
        scheduledTime: event.scheduledTime,
      }),
    );
    await check(
      {
        read: () => env.STATE.get("status", { cacheTtl: 30 }),
        save: (value) => env.STATE.put("status", value),
        async notify(alert, reason, at) {
          const raw = [
            `From: Listening room <${from}>`,
            `To: ${env.RECIPIENT}`,
            `Subject: ${subjects[alert]}`,
            `Date: ${new Date(at).toUTCString()}`,
            `Message-ID: <music-${alert}-${at}@guidefari.com>`,
            "MIME-Version: 1.0",
            "Content-Type: text/plain; charset=UTF-8",
            "",
            reason,
            "",
            `Checked at ${new Date(at).toUTCString()}.`,
            "https://music.guidefari.com/",
            "",
          ].join("\r\n");
          try {
            await env.MAIL.send(new EmailMessage(from, env.RECIPIENT, raw));
          } catch {
            throw new Error("Cloudflare rejected the uptime notification");
          }
          await Effect.runPromise(Effect.logInfo("Notification accepted", { alert }));
        },
      },
      event.scheduledTime,
      site,
      history,
    );
  },
};
