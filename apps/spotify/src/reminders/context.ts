import type { ListenerSession } from "../../shared/listener";
import type { ReminderClient, ReminderResult } from "./client";
import type { ReminderCommands } from "./commands";
import type { draftStore } from "./draft";

export type ReminderContext = {
  readonly api: ReminderClient;
  readonly commands: ReminderCommands;
  readonly drafts: ReturnType<typeof draftStore>;
  readonly now: () => number;
  readonly uuid: () => string;
  readonly run: (task: () => Promise<void>) => void;
  readonly session: () => Promise<ReminderResult<ListenerSession>>;
  readonly connect: (
    session: ListenerSession,
    draftId: string | null,
  ) => ReturnType<ReminderClient["connect"]>;
  readonly changed: () => void;
};
