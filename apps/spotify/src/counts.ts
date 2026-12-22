import { number } from "./room";

export const count = (total: number, one: string, many = `${one}s`) =>
  `${number(total)} ${total === 1 ? one : many}`;

export const meta = (...parts: ReadonlyArray<string | null | false | undefined>) =>
  parts.filter(Boolean).join(" · ");
