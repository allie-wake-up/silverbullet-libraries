import ICAL from "ical.js";

// The phrase's rule, with its end kept apart: advance() applies the end itself.
export type Repeat = { rule: string; until?: string; count?: number };

const UNITS: Record<string, string> = {
  day: "DAILY",
  week: "WEEKLY",
  month: "MONTHLY",
  year: "YEARLY",
};
const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const DAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const PHRASE =
  /^every (?:(\d+) )?(day|week|month|year)s?(?: on (.+?))?(?: until (\d{4}-\d{2}-\d{2})| for (\d+) times?)?$/;
const ORDINALS: Record<string, number> = {
  "1st": 1,
  "2nd": 2,
  "3rd": 3,
  "4th": 4,
  last: -1,
};

export function isRealDate(date: string): boolean {
  const time = Date.parse(`${date}T00:00Z`);
  return !isNaN(time) && new Date(time).toISOString().startsWith(date);
}

function dayCode(name: string): string | undefined {
  const index = DAY_NAMES.findIndex(
    (day) => day === name || day.slice(0, 3) === name,
  );
  return DAYS[index];
}

function weekdays(text: string): string | null {
  const codes = text.split(/\s*,\s*/).map(dayCode);
  return codes.every(Boolean) ? `;BYDAY=${codes.join(",")}` : null;
}

function monthday(text: string): string | null {
  const date = /^the (\d{1,2})(?:st|nd|rd|th)$/.exec(text);
  if (date) {
    const day = Number(date[1]);
    return day >= 1 && day <= 31 ? `;BYMONTHDAY=${day}` : null;
  }
  const weekday = /^the (1st|2nd|3rd|4th|last) ([a-z]+)$/.exec(text);
  const code = weekday && dayCode(weekday[2]);
  return code ? `;BYDAY=${ORDINALS[weekday[1]]}${code}` : null;
}

// Null for a phrase that isn't supported.
export function parseRepeat(phrase: string): Repeat | null {
  const match = PHRASE.exec(phrase.trim().toLowerCase().replace(/\s+/g, " "));
  if (!match) {
    return null;
  }
  const [, interval = "1", unit, on, until, count] = match;
  if (
    Number(interval) < 1 ||
    (count && Number(count) < 1) ||
    (until && !isRealDate(until))
  ) {
    return null;
  }
  let days: string | null = "";
  if (on) {
    days =
      unit === "week" ? weekdays(on) : unit === "month" ? monthday(on) : null;
  }
  if (days === null) {
    return null;
  }
  return {
    rule: `FREQ=${UNITS[unit]};INTERVAL=${Number(interval)}${days}`,
    ...(until && { until }),
    ...(count && { count: Number(count) }),
  };
}

function withCount(phrase: string, count: number): string {
  return phrase.replace(
    /\d+\s+times?\s*$/i,
    `${count} ${count === 1 ? "time" : "times"}`,
  );
}

export type Advanced = { due: string; repeat: string };

// The first date after both today and due, or null when the series is over.
// Skipped dates use up a count, so the phrase returned has what's left of it.
export function advance(
  due: string,
  phrase: string,
  today: string,
): Advanced | null {
  const repeat = parseRepeat(phrase);
  if (!repeat) {
    throw new Error(`Unsupported repeat: ${phrase}`);
  }
  const [dueDate, time] = due.split("T");
  const after = dueDate > today ? dueDate : today;
  const [, month, day] = dueDate.split("-").map(Number);
  // Without a month and day, ical.js moves Feb 29 to Mar 1 in other years
  const rule = repeat.rule.startsWith("FREQ=YEARLY")
    ? `${repeat.rule};BYMONTH=${month};BYMONTHDAY=${day}`
    : repeat.rule;
  const dates = ICAL.Recur.fromString(rule).iterator(
    ICAL.Time.fromDateString(dueDate),
  );
  let used = 1;
  for (let next = dates.next(); next; next = dates.next()) {
    const date = next.toString();
    if (date <= dueDate) {
      continue;
    }
    if (
      (repeat.until && date > repeat.until) ||
      (repeat.count && used >= repeat.count)
    ) {
      return null;
    }
    if (date > after) {
      return {
        due: time ? `${date}T${time}` : date,
        repeat: repeat.count ? withCount(phrase, repeat.count - used) : phrase,
      };
    }
    used++;
  }
  if (!repeat.until && !repeat.count) {
    throw new Error(`Couldn't find the next date for "${phrase}".`);
  }
  return null;
}
