const dayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
});
const archiveDayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const trusted = /^https:\/\/(?:i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)\/image\/[0-9a-f]{40}$/;

export function artFor(artwork: Readonly<Record<string, string>>, uri: string | null) {
  const url = uri ? artwork[uri] : undefined;
  return url && trusted.test(url) ? url : null;
}

export function dayLabel(value: number, now: number) {
  const date = new Date(value);
  const reference = new Date(now);
  if (date.toDateString() === reference.toDateString()) {
    return "Today";
  }
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }
  return (date.getFullYear() === reference.getFullYear() ? dayFormat : archiveDayFormat).format(
    date,
  );
}
