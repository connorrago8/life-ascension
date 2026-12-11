import { createElement, type ReactNode } from 'react';
import { mergeMemory } from './memory.ts';
import { purposeRows } from './purposeCopy.ts';
import { ALL_MEMORY_SEEDS } from './seeds.ts';
import type { MemoryEntry, SpecialistRun } from './types.ts';

const EPISTEMIC_LABEL: Record<MemoryEntry['epistemic'], string> = {
  verified: 'Verified',
  self_reported: 'You said',
  interpretation: 'Guess',
  unknown: 'Unknown',
};

export const STARTER_HEADING: Record<SpecialistRun['specialist'], string> = {
  health: 'Health Director',
  finance: 'Finance Director',
};

/** Text-first, read-only. Every generated quest expands to its five purpose rows. No free text, no figures. */
export function StarterQuestView({ run, memory }: { run: SpecialistRun; memory?: readonly MemoryEntry[] }): ReactNode {
  const notes = mergeMemory(
    ALL_MEMORY_SEEDS.filter((seed) => seed.specialist === run.specialist),
    [...(memory ?? []), ...run.memoryProposals],
  );
  return createElement('section', { className: 'ascension-track specialist-starter', 'aria-label': `${STARTER_HEADING[run.specialist]} quests` },
    createElement('p', { className: 'eyebrow' }, `${STARTER_HEADING[run.specialist].toUpperCase()} · ASSIGNED FOR TODAY`),
    run.assignments.length === 0
      ? createElement('p', { className: 'muted' }, 'Nothing new assigned today. Nothing is owed.')
      : createElement('ul', { className: 'ascension-templates' }, run.assignments.map((assignment) => {
        const rows = purposeRows(assignment.purpose);
        return createElement('li', { key: assignment.key, className: 'ascension-row', 'data-rule': assignment.ruleId },
          createElement('div', null,
            createElement('strong', null, assignment.title),
            createElement('span', { className: 'muted' }, assignment.autoAssigned ? 'Assigned' : 'Suggested · optional, skipping costs nothing'),
            createElement('details', null,
              createElement('summary', null, 'Why this quest'),
              createElement('dl', { className: 'specialist-purpose' },
                createElement('dt', null, 'Assigned by'), createElement('dd', null, rows.assignedBy),
                createElement('dt', null, 'Supports'), createElement('dd', null, rows.supports),
                createElement('dt', null, 'Why now'), createElement('dd', null, rows.whyNow),
                createElement('dt', null, 'Progression stage'), createElement('dd', null, rows.progressionStage),
                createElement('dt', null, 'Completion method'), createElement('dd', null, rows.completionMethod),
              ),
            ),
          ),
        );
      })),
    createElement('details', null,
      createElement('summary', null, 'What I remember'),
      createElement('ul', { className: 'specialist-memory' }, notes.map((note) => createElement('li', { key: note.key, 'data-epistemic': note.epistemic },
        createElement('span', { className: 'nutrition-badge' }, EPISTEMIC_LABEL[note.epistemic]),
        ` ${note.body}`,
      ))),
      createElement('p', { className: 'muted' }, 'Starting notes from the playbook. Saved and editable once specialist memory is live on TEST.'),
    ),
  );
}
