export interface FramingStep {
  readonly label: string;
  readonly previous: string;
  readonly incoming: string;
  readonly answer: string;
  readonly status: string;
}

export async function pause(signal: AbortSignal, delay: number) {
  signal.throwIfAborted();
  await new Promise<void>((resolve) => {
    const timer = setTimeout(finish, delay);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    }
    signal.addEventListener("abort", finish, { once: true });
  });
  signal.throwIfAborted();
}
