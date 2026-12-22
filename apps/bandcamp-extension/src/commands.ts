import { Schema } from "effect";
import type { View } from "./scrobbler";

export const Command = Schema.Struct({
  command: Schema.Literals(["view", "connect", "enable", "disable", "skip"]),
});
export type Command = typeof Command.Type;
export type Reply = { readonly failed: boolean; readonly view: View };
