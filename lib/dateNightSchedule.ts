import type { DateNightDue } from './dateNightPlan.ts';

const zone = 'America/Chicago';
export function dateSlot(at: Date): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at);
  const part = (name: string) => parts.find((p) => p.type === name)?.value ?? '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}
export function draftSlot(due: DateNightDue, now = new Date()) {
  const current = dateSlot(now);
  const time = `${String(due.hour).padStart(2, '0')}:${String(due.minute).padStart(2, '0')}`;
  if (due.date) return { date: due.date, time };
  const d = new Date(current.date + 'T12:00:00Z');
  const weekday = d.getUTCDay() || 7;
  let offset = (due.weekday - weekday + 7) % 7;
  if (offset === 0 && time <= current.time) offset = 7;
  d.setUTCDate(d.getUTCDate() + offset);
  return { date: d.toISOString().slice(0, 10), time };
}
export function dateLabel(iso: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(new Date(iso));
}
