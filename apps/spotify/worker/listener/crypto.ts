import { Schema } from "effect";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const keyId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,32}$/));
const keyMaterial = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/));
const keyring = Schema.Struct({ active: keyId, keys: Schema.Record(keyId, keyMaterial) });

export function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function fromBase64url(value: string) {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
}

export const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

export async function digest(value: string) {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}

export function cipher(raw: string) {
  const ring = Schema.decodeUnknownSync(Schema.fromJsonString(keyring))(raw);
  const keys = new Map(Object.entries(ring.keys));
  async function findKey(id: string) {
    const value = keys.get(id);
    if (!value) {
      throw new Error("Listener encryption key unavailable");
    }
    return crypto.subtle.importKey("raw", fromBase64url(value), "AES-GCM", false, [
      "encrypt",
      "decrypt",
    ]);
  }

  return {
    async seal(context: string, value: string) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
        await findKey(ring.active),
        encoder.encode(value),
      );
      return `${ring.active}.${base64url(iv)}.${base64url(new Uint8Array(encrypted))}`;
    },
    async open(context: string, envelope: string) {
      const [id, iv, encrypted, extra] = envelope.split(".");
      if (!id || !iv || !encrypted || extra !== undefined) {
        throw new Error("Invalid listener envelope");
      }
      return decoder.decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: fromBase64url(iv), additionalData: encoder.encode(context) },
          await findKey(id),
          fromBase64url(encrypted),
        ),
      );
    },
  };
}

export type Cipher = ReturnType<typeof cipher>;
