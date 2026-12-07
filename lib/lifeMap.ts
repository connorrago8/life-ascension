export const LIFE_MAP_PROMPTS = {
  antiVision: 'What happens if nothing changes?',
  vision: 'What does winning look like?',
  identity: 'I am the type of person who...',
  mission1y: 'What is the one-year mission?',
  constraints: 'What rules do you keep?',
} as const;

export function lifeMapText(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : 'Not set yet';
}

export { milestoneProgress } from './lifeLevers.ts';

export function bossProgressLabel(done: number, target: number | null): string {
  if (target && target > 0) return `${done} of ${target}`;
  return `${done} completed`;
}
