const DAY_MS = 86_400_000;

/** The calendar day (`YYYY-MM-DD`) of an instant, in the app's time zone. */
export function dayOf(date, tzOffsetMinutes) {
  return new Date(date.getTime() + tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

/** The day `days` before `date` (use a negative `days` for the future). */
export function daysAgo(date, days, tzOffsetMinutes) {
  return dayOf(new Date(date.getTime() - days * DAY_MS), tzOffsetMinutes);
}

export const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);
