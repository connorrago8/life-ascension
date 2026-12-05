/** Calendar day from a date column. ISO timestamps keep the first 10 characters. */
export function dueDayKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const key = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}
