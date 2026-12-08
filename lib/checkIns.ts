export const FEELING_PROMPT = 'How are you feeling today?';
export const HELP_PROMPT = 'What would help this week?';

export function checkInProblem(feeling: string, help: string): string | null {
  const mood = feeling.trim();
  const note = help.trim();
  if (!mood && !note) return 'Write at least one note.';
  if (mood.length > 500 || note.length > 500) return 'Keep it under 500 characters.';
  if (/[<>]/.test(mood + note)) return 'Plain text only.';
  return null;
}

export function shareLabel(name: string, shared: boolean): string {
  return shared ? 'Stop sharing' : `Share with ${name}`;
}
