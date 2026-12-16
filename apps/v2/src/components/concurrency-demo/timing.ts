const fetchTimes = [2000, 1600, 2400, 1900, 2300, 1700, 2200, 1800];

export const poolTiming = {
  leadMs: 400,
  fetchMs: (id: number) => fetchTimes[id - 1] ?? 2000,
  saveMs: 1000,
  tickMs: 100,
};

export const longestImportMs = Math.max(...fetchTimes) + poolTiming.saveMs;
