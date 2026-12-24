const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const partsAt = (formatter, instant) => Object.fromEntries(
  formatter.formatToParts(new Date(instant)).map(({ type, value }) => [type, Number(value)])
);

// Compute the offset for a particular instant in the user's IANA zone.
const offsetAt = (formatter, instant) => {
  const { year, month, day, hour, minute } = partsAt(formatter, instant);
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  return (localAsUtc - instant) / MINUTE_MS;
};

export const buildExploreSearchPayload = (
  userId, query, date, time, timeZone
) => {
  const payload = { userId, query };
  if (date) payload.date = date;
  if (time) payload.time = time;
  if (!date || !time) return payload;

  const [, yearText, monthText, dayText] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) ?? [];
  const [, hourText, minuteText] = /^(\d{2}):(\d{2})$/.exec(time) ?? [];
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  const wallDate = new Date(wallTime);
  if (!Number.isFinite(wallTime) || wallDate.getUTCFullYear() !== year || wallDate.getUTCMonth() + 1 !== month ||
      wallDate.getUTCDate() !== day || wallDate.getUTCHours() !== hour || wallDate.getUTCMinutes() !== minute) {
    throw new Error("Choose a valid date and time.");
  }

  let formatter;
  let zone;
  try {
    zone = timeZone === undefined ? Intl.DateTimeFormat().resolvedOptions().timeZone : timeZone;
    if (!zone) throw new Error();
    formatter = new Intl.DateTimeFormat("en-GB-u-ca-gregory-nu-latn", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
  } catch {
    throw new Error("Your device time zone is unavailable. Choose a date or time alone.");
  }

  // Both offsets around a clock change are candidates. Round-tripping distinguishes
  // a valid time from a skipped or repeated local minute.
  const offsets = new Set([
    offsetAt(formatter, wallTime - DAY_MS),
    offsetAt(formatter, wallTime),
    offsetAt(formatter, wallTime + DAY_MS),
  ]);
  const matches = [...offsets].filter((offset) => {
    if (!Number.isInteger(offset) || Math.abs(offset) > 840) return false;
    const fields = partsAt(formatter, wallTime - offset * MINUTE_MS);
    return fields.year === year && fields.month === month && fields.day === day &&
      fields.hour === hour && fields.minute === minute;
  });
  if (matches.length === 0) throw new Error("This local time does not exist. Choose another time.");
  if (matches.length > 1) throw new Error("This local time occurs twice when clocks change. Choose another time.");

  payload.timeZone = zone;
  payload.utcOffsetMinutes = matches[0];
  return payload;
};
