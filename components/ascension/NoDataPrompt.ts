import { createElement, type ReactNode } from 'react';
import { NO_DATA_PROMPT, noDataPromptVisible } from '../../lib/ascension/dayEvidence.ts';
import type { SessionRole } from '../../lib/companionAccess.ts';

/**
 * Private prompt for one unknown auto-tracked day. Companion sessions render
 * nothing. The sentence has no amounts and no nutrition numbers.
 */
export function NoDataPrompt({
  role,
  day,
  busy,
  onAdd,
  onDismiss,
}: {
  role: SessionRole;
  day: string;
  busy?: boolean;
  onAdd: () => void;
  onDismiss: () => void;
}): ReactNode {
  if (!noDataPromptVisible(role)) return null;
  return createElement('p', { className: 'muted', 'data-no-data-prompt': 'true', 'data-day': day },
    createElement('time', { dateTime: day }, day),
    ' ',
    NO_DATA_PROMPT,
    ' ',
    createElement('button', { type: 'button', className: 'btn', disabled: busy, onClick: onAdd }, 'Add'),
    ' ',
    createElement('button', { type: 'button', className: 'btn ghost', disabled: busy, onClick: onDismiss }, 'Dismiss'),
  );
}
