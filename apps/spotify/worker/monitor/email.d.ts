declare module "cloudflare:email" {
  import type { EmailMessage as Message } from "@cloudflare/workers-types";
  export const EmailMessage: {
    new (from: string, to: string, raw: string): Message;
  };
}
