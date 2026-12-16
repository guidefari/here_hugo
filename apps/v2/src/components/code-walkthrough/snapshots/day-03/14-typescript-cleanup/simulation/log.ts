const started = performance.now();

export function log(message: string) {
  console.log(
    `[${((performance.now() - started) / 1000).toFixed(2)}s] ${message}`,
  );
}
