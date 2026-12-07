export const productIds = [1, 2, 3, 4, 5, 6, 7, 8];

export const timing = { fetchMs: 300, saveMs: 150, stopMs: 100 };

const started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}
