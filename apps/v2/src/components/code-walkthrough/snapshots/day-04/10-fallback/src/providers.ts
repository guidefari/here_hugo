export type Provider = (signal: AbortSignal) => AsyncIterable<string>;

export class Unavailable extends Error {}

export function providers(emit: (line: string) => void, late: boolean) {
  const primary: Provider = async function* (signal) {
    emit("Primary: waiting for text");
    await pause(signal);
    if (late) {
      yield "On weekdays,";
      await pause(signal);
    }
    emit("Primary: unavailable");
    throw new Unavailable("Connection lost");
  };
  const backup: Provider = async function* (signal) {
    emit("Backup: waiting for text");
    await pause(signal);
    yield "The café closes";
    await pause(signal);
    yield " at 6 pm on weekdays.";
  };
  return { primary, backup };
}

function pause(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, 600);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}
