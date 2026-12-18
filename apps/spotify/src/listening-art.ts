const dayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

const trusted = /^https:\/\/(?:i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)\/image\/[0-9a-f]{40}$/;

export function artFor(artwork: Readonly<Record<string, string>>, uri: string | null) {
  const url = uri ? artwork[uri] : undefined;
  return url && trusted.test(url) ? url : null;
}

export function dayLabel(value: number, now: number) {
  const date = new Date(value);
  if (date.toDateString() === new Date(now).toDateString()) {
    return "Today";
  }
  return date.toDateString() === new Date(now - 86_400_000).toDateString()
    ? "Yesterday"
    : dayFormat.format(date);
}
