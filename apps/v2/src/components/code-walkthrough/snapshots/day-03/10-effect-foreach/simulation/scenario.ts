export const productIds = [1, 2, 3, 4, 5, 6, 7, 8];

export const timing = {
  fetchMs: (id: number) =>
    [2000, 1600, 2400, 1900, 2300, 1700, 2200, 1800][id - 1] ?? 2000,
  saveMs: 1000,
};

const started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}
