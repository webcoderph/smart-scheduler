import { CONFIG } from "./config";

function partsIn(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value])) as Record<string, string>;
}

function offsetMs(date: Date, tz: string) {
  const p = partsIn(date, tz);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Wall-clock time in `tz` -> the matching UTC instant. */
function zonedToUtc(y: number, m: number, d: number, h: number, min: number, tz: string) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  return new Date(guess - offsetMs(new Date(guess), tz));
}

/** Every bookable slot start (UTC) inside the host's working hours. */
export function generateSlots(now = new Date()): Date[] {
  const { timezone, slotMinutes, startHour, endHour, workDays, daysAhead, minNoticeHours } = CONFIG;
  const t = partsIn(now, timezone);
  const earliest = now.getTime() + minNoticeHours * 3_600_000;
  const out: Date[] = [];

  for (let i = 0; i <= daysAhead; i++) {
    const day = new Date(Date.UTC(+t.year, +t.month - 1, +t.day + i));
    if (!workDays.includes(day.getUTCDay())) continue;
    for (let mins = startHour * 60; mins + slotMinutes <= endHour * 60; mins += slotMinutes) {
      const start = zonedToUtc(
        day.getUTCFullYear(),
        day.getUTCMonth() + 1,
        day.getUTCDate(),
        Math.floor(mins / 60),
        mins % 60,
        timezone,
      );
      if (start.getTime() >= earliest) out.push(start);
    }
  }
  return out;
}
