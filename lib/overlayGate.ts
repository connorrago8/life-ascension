/** One full-screen story at a time: a level-up sheet waits while a tutorial is open. */
export const TUTORIAL_EVENT = 'la-tutorial-change';

type Gate = { __laTutorials?: number };

export function tutorialOpen(): boolean {
  if (typeof window === 'undefined') return false;
  return ((window as unknown as Gate).__laTutorials ?? 0) > 0;
}

export function trackTutorial(delta: 1 | -1): void {
  if (typeof window === 'undefined') return;
  const gate = window as unknown as Gate;
  gate.__laTutorials = Math.max(0, (gate.__laTutorials ?? 0) + delta);
  window.dispatchEvent(new Event(TUTORIAL_EVENT));
}
