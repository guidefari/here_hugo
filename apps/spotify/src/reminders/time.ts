const hour = 3_600_000;

function localStamp(format: Intl.DateTimeFormat, instant: number) {
  const parts = new Map(format.formatToParts(instant).map(({ type, value }) => [type, value]));
  const year = parts.get("year")?.padStart(4, "0");
  return `${year}-${parts.get("month")}-${parts.get("day")}T${parts.get("hour")}:${parts.get("minute")}:${parts.get("second")}`;
}

export function reminderInstants(localDateTime: string, timeZone: string): ReadonlyArray<string> {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localDateTime) || !/^[A-Za-z]/.test(timeZone)) {
    return [];
  }
  const wallTime = `${localDateTime}:00`;
  const neutral = Date.parse(`${wallTime}Z`);
  if (!Number.isFinite(neutral) || new Date(neutral).toISOString() !== `${wallTime}.000Z`) {
    return [];
  }
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en", {
      calendar: "iso8601",
      numberingSystem: "latn",
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
  } catch {
    return [];
  }
  const matches = new Set<number>();
  for (let sample = neutral - 36 * hour; sample <= neutral + 36 * hour; sample += 6 * hour) {
    const offset = Date.parse(`${localStamp(format, sample)}Z`) - sample;
    const candidate = neutral - offset;
    if (Number.isFinite(candidate) && localStamp(format, candidate) === wallTime) {
      matches.add(candidate);
    }
  }
  return [...matches].sort((a, b) => a - b).map((instant) => new Date(instant).toISOString());
}

export function zonedTime(instant: string, timeZone?: string) {
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime())) {
    return "Time unavailable";
  }
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "shortOffset",
  }).format(date);
}
