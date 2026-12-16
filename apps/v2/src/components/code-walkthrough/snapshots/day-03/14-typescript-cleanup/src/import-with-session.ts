import type { SessionOperations } from "./session.ts";

export async function importWithSession<Session>(
  operations: SessionOperations<Session>,
  signal: AbortSignal,
): Promise<void> {
  const session = await operations.openSession();
  try {
    await operations.importProduct(session, signal);
  } finally {
    await operations.closeSession(session);
  }
}
