export const FEELING_PROMPT = 'How are you feeling today?';
export const HELP_PROMPT = 'What would help this week?';
export const CHECK_IN_PROMPTS = [
  { key: 'feeling', label: 'What felt good this week?' },
  { key: 'heavy', label: 'What felt heavy?' },
  { key: 'help', label: 'What do I need more or less of?' },
  { key: 'appreciation', label: 'One thing I appreciate' },
] as const;

export type CheckInField = typeof CHECK_IN_PROMPTS[number]['key'];
export type CheckInResponses = Record<CheckInField, string>;
export const emptyResponses = (): CheckInResponses => ({ feeling: '', heavy: '', help: '', appreciation: '' });

export function checkInProblem(...answers: string[]): string | null {
  if (!answers.some(answer => answer.trim())) return 'Write at least one note, or skip for now.';
  if (answers.some(answer => answer.trim().length > 500)) return 'Keep each answer under 500 characters.';
  if (answers.some(answer => /[<>]/.test(answer))) return 'Plain text only.';
  return null;
}

export function shareLabel(name: string, shared: boolean): string {
  return shared ? 'Stop sharing' : `Share with ${name}`;
}

export function promptLabel(key: CheckInField, weekly: boolean): string {
  if (!weekly && key === 'feeling') return FEELING_PROMPT;
  if (!weekly && key === 'help') return HELP_PROMPT;
  return CHECK_IN_PROMPTS.find(prompt => prompt.key === key)!.label;
}
