export type DeckCard = { id: string; title: string; note: string; suggested: string };

export const IZZY_QUEST_DECK: readonly DeckCard[] = [
  { id: 'D01', title: 'Take out the recycling', note: 'Can you handle this one for us?', suggested: 'Tonight 7:00 PM' },
  { id: 'D02', title: 'Pick a movie for us', note: 'Surprise me with something good.', suggested: 'Friday 6:00 PM' },
  { id: 'D03', title: 'Bring home our favorite snack', note: 'A little snack run would be nice.', suggested: 'Today 7:00 PM' },
  { id: 'D04', title: 'Water the plants', note: 'Give the plants some love.', suggested: 'Tomorrow 8:00 AM' },
  { id: 'D05', title: 'Put away the clean dishes', note: 'Can you clear the kitchen?', suggested: 'Tonight 8:00 PM' },
  { id: 'D06', title: 'Plan a cozy date at home', note: 'Make it our kind of night.', suggested: 'Saturday 5:00 PM' },
  { id: 'D07', title: 'Call your mom', note: "I think she'd love to hear from you.", suggested: 'Sunday 5:00 PM' },
  { id: 'D08', title: 'Find a recipe for dinner', note: 'Pick something we can make.', suggested: 'Thursday 5:00 PM' },
  { id: 'D09', title: 'Fold the laundry', note: "Let's get this pile out of here.", suggested: 'Tomorrow 7:00 PM' },
  { id: 'D10', title: 'Choose a walking route', note: 'Find somewhere new for us.', suggested: 'Saturday 10:00 AM' },
  { id: 'D11', title: 'Organize the entryway', note: 'This would make the week easier.', suggested: 'Sunday 3:00 PM' },
  { id: 'D12', title: 'Pick a board game', note: "Let's have a game night.", suggested: 'Friday 7:00 PM' },
  { id: 'D13', title: 'Plan a free weekend outing', note: 'Something fun, no big spending.', suggested: 'Thursday 8:00 PM' },
  { id: 'D14', title: 'Help with the groceries', note: 'Can you take care of the list?', suggested: 'Saturday 11:00 AM' },
  { id: 'D15', title: 'Write a sweet note', note: 'A few words from you would make my day.', suggested: 'Sunday 8:00 PM' },
];

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export type DeckDue = {
  date: string | null;
  timeLabel: string;
  passed: boolean;
  ask: string | null;
  note: string;
};

function chicagoParts(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hour = map.hour === '24' ? 0 : Number(map.hour);
  return {
    year: Number(map.year), month: Number(map.month), day: Number(map.day),
    hour, minute: Number(map.minute),
    weekday: map.weekday.toLowerCase(),
  };
}

function ymd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return ymd(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

function clock(text: string): { minutes: number; label: string } {
  const match = text.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return { minutes: 0, label: '' };
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === 'PM') hour += 12;
  return { minutes: hour * 60 + Number(match[2]), label: `${match[1]}:${match[2]} ${match[3].toUpperCase()}` };
}

export function resolveDeckDue(card: DeckCard, now: Date, timeZone = 'America/Chicago'): DeckDue {
  const local = chicagoParts(now, timeZone);
  const today = ymd(local.year, local.month, local.day);
  const gameDay = local.hour * 60 + local.minute < 5 * 60 ? addDays(today, -1) : today;
  const { minutes, label } = clock(card.suggested);
  const head = card.suggested.replace(/\s+\d{1,2}:\d{2}\s*(AM|PM)/i, '').toLowerCase();
  let date = today;
  if (head === 'tomorrow') date = addDays(today, 1);
  else if (head === 'tonight') date = gameDay;
  else if (head === 'today') date = today;
  else {
    const target = WEEKDAYS.indexOf(head);
    const current = WEEKDAYS.indexOf(local.weekday);
    const delta = (target - current + 7) % 7;
    date = addDays(today, delta);
  }
  const nowMinutes = local.hour * 60 + local.minute;
  const passed = date < today || (date === today && minutes <= nowMinutes) || (head === 'tonight' && date < today);
  const note = `${card.note} Suggested time: ${label}.`;
  return {
    date: passed && (head === 'today' || head === 'tonight' || WEEKDAYS.includes(head) && date === today) ? null : date,
    timeLabel: label,
    passed: passed && (head === 'today' || head === 'tonight' || date === today),
    ask: passed && (head === 'today' || head === 'tonight' || date === today) ? 'That time has passed. Tomorrow or no due date?' : null,
    note,
  };
}
