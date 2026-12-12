/**
 * Free-text plan dates. Pure: every result is relative to a game-day string (YYYY-MM-DD in
 * America/Chicago, 5 AM boundary) passed in by the caller, so it never shifts by device time zone.
 */
export type ParsedPlan = { date: string; time: string | null; title: string; shared: boolean; raw: string };

const MONTHS: Record<string, number> = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
const WEEKDAYS: Record<string, number> = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 };
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
const WEEKDAY_RE = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length).join('|');

const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(day: string, n: number): string { const d = utc(day); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
export function weekdayOf(day: string): number { return utc(day).getUTCDay(); }
const pad = (n: number) => String(n).padStart(2, '0');

function validDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const out = `${y}-${pad(m)}-${pad(d)}`;
  return iso(utc(out)) === out ? out : null;
}

/** Month/day without a year: this year, or next year when it is more than 60 days in the past. */
function withYear(today: string, m: number, d: number, y?: number): string | null {
  if (y) return validDate(y < 100 ? 2000 + y : y, m, d);
  const year = Number(today.slice(0, 4));
  const here = validDate(year, m, d);
  if (!here) return null;
  return (utc(today).getTime() - utc(here).getTime()) / 86400000 > 60 ? validDate(year + 1, m, d) : here;
}

type Hit = { date: string; start: number; end: number };

/** Finds the first date in text. "next Fri" means Friday of next week (Mon-Sun weeks); a bare weekday means its next occurrence, today included. */
export function findDate(text: string, today: string): Hit | null {
  const t = text.toLowerCase();
  const tries: [RegExp, (m: RegExpExecArray) => string | null][] = [
    [/\b(\d{4})-(\d{2})-(\d{2})\b/, m => validDate(+m[1], +m[2], +m[3])],
    [new RegExp(`\\b(?:(?:${WEEKDAY_RE}),?\\s+)?(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`), m => withYear(today, MONTHS[m[1]], +m[2], m[3] ? +m[3] : undefined)],
    [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RE})\\b`), m => withYear(today, MONTHS[m[2]], +m[1])],
    [new RegExp(`\\b(?:(?:${WEEKDAY_RE}),?\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\b`), m => withYear(today, +m[1], +m[2], m[3] ? +m[3] : undefined)],
    [/\b(?:later today|this morning|this afternoon|this evening|today|tonight)\b/, () => today],
    [/\btomorrow\b/, () => addDays(today, 1)],
    [new RegExp(`\\bnext\\s+(${WEEKDAY_RE})\\b`), m => {
      const wd = WEEKDAYS[m[1]];
      const mondayNext = addDays(today, ((8 - weekdayOf(today)) % 7) || 7);
      return addDays(mondayNext, (wd + 6) % 7);
    }],
    [new RegExp(`\\b(?:this\\s+|on\\s+)?(${WEEKDAY_RE})\\b`), m => addDays(today, (WEEKDAYS[m[1]] - weekdayOf(today) + 7) % 7)],
    [/\bnext week\b/, () => addDays(today, 7)],
  ];
  for (const [re, fn] of tries) {
    const m = re.exec(t);
    if (!m) continue;
    const date = fn(m);
    if (date) return { date, start: m.index, end: m.index + m[0].length };
  }
  return null;
}

/** First clock time, as HH:MM (24h). Ranges keep the start. "noon" works. */
export function findTime(text: string): { time: string; start: number; end: number } | null {
  const t = text.toLowerCase();
  const noon = /\bnoon\b/.exec(t);
  const range = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–]\s*\d{1,2}(?::\d{2})?\s*(am|pm)\b/.exec(t);
  if (range) {
    let h = +range[1]; const min = range[2] ? +range[2] : 0; const ap = range[3] ?? range[4];
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h <= 23 && min <= 59) return { time: `${pad(h)}:${pad(min)}`, start: range.index, end: range.index + range[0].length };
  }
  const m = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?:\s*[-–]\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?/.exec(t)
    ?? /\b(?:at\s+)?(\d{1,2}):(\d{2})(?:\s*(am|pm))?(?:\s*[-–]\s*\d{1,2}:\d{2}\s*(?:am|pm)?)?/.exec(t);
  if (m) {
    let h = +m[1]; const min = m[2] ? +m[2] : 0; const ap = (m[3] ?? '').replace(/\./g, '');
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h > 23 || min > 59) return null;
    // Range like "7:00 – 9:00pm": the start shares the end's pm.
    if (!ap && /[-–]\s*\d{1,2}(?::\d{2})?\s*pm/.test(t.slice(m.index)) && h < 12) h += 12;
    return { time: `${pad(h)}:${pad(min)}`, start: m.index, end: m.index + m[0].length };
  }
  if (noon) return { time: '12:00', start: noon.index, end: noon.index + 4 };
  return null;
}

const SHARED = /\b(we|us|our|together|both of us|with (?:izzy|connor|my partner))\b/i;

function cleanTitle(text: string): string {
  return text
    .replace(/\b(?:at|on|from|this|next)\s*$/i, '')
    .replace(/\s*[-–|,:;]\s*$/g, '')
    .replace(/^\s*[-–|,:;•*]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^(?:at|on|-)\s+/i, '');
}

function strip(text: string, hit: { start: number; end: number } | null): string {
  return hit ? text.slice(0, hit.start) + ' ' + text.slice(hit.end) : text;
}

/** One plan from one chunk of text. Null when no date is found. */
export function parsePlan(raw: string, today: string): ParsedPlan | null {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const date = findDate(text, today);
  if (!date) return null;
  let rest = strip(text, date);
  rest = strip(rest, findTime(rest));
  const time = findTime(text.slice(0, date.start) + ' ' + text.slice(date.end));
  rest = rest.replace(/\b(19|20)\d{2}\b/g, ' ').replace(/\b(all day|busy|event)\b/gi, ' ');
  rest = rest.replace(/^\s*(?:we|i)\s+(?:have|got|are going to|'re going to|'m going to)\s+(?:a\s+|an\s+)?/i, '');
  const title = cleanTitle(rest).replace(/^./, c => c.toUpperCase()).slice(0, 80);
  if (!title) return null;
  return { date: date.date, time: time?.time ?? null, title, shared: SHARED.test(text), raw: text };
}

/** Pasted calendar text or a plan list: one or more plans per line (split on ";" or " | "). */
export function parsePlanList(raw: string, today: string): { plans: ParsedPlan[]; skipped: string[] } {
  const plans: ParsedPlan[] = []; const skipped: string[] = [];
  for (const line of (raw ?? '').replace(/\r/g, '').split(/\n|;|\s\|\s/)) {
    const text = line.trim();
    if (!text) continue;
    const plan = parsePlan(text, today);
    if (plan) plans.push(plan); else skipped.push(text);
  }
  return { plans, skipped };
}
