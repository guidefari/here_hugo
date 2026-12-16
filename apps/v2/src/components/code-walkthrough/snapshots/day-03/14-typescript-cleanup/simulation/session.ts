export interface ImportSession {
  state: "open" | "closed";
  closeCount: number;
}

export type SessionEvent =
  | { readonly type: "opened" }
  | { readonly type: "begin"; readonly lane: "importing" | "close session" }
  | {
      readonly type: "end";
      readonly lane: "importing" | "close session";
      readonly interrupted: boolean;
    }
  | { readonly type: "closed" };

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export function createImportSimulation(
  emit: (event: SessionEvent) => void = () => {},
) {
  const session: ImportSession = { state: "closed", closeCount: 0 };
  return {
    session,
    openSession: async () => {
      session.state = "open";
      emit({ type: "opened" });
      return session;
    },
    importProduct: async (current: ImportSession, signal: AbortSignal) => {
      if (current.state !== "open") throw new Error("Session is not open");
      emit({ type: "begin", lane: "importing" });
      try {
        await wait(4000, signal);
      } finally {
        emit({ type: "end", lane: "importing", interrupted: signal.aborted });
      }
    },
    closeSession: async (current: ImportSession) => {
      current.closeCount += 1;
      emit({ type: "begin", lane: "close session" });
      const simulatedAcknowledgementMs = 1000;
      await wait(simulatedAcknowledgementMs);
      current.state = "closed";
      emit({ type: "end", lane: "close session", interrupted: false });
      emit({ type: "closed" });
    },
  };
}
