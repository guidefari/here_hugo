import type { View } from "@effect/ui";
import type { Message } from "./room";

type Single = View.Children<typeof Message.Type, never>[number];
export type Slots = ReadonlyArray<Single>;
export type Slot = Single | Slots;
