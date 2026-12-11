import type { EvidenceLevel } from './types.ts';

export type CompletionDecision = {
  action: 'auto_complete' | 'one_tap_confirm' | 'none';
  /** True only when this decision may pay. A second source for the same quest never pays. */
  pays: boolean;
  reason: string;
};

/**
 * v3.1: only Verified data and an explicit self-report may complete a quest
 * with no tap. Estimated and Uncertain stay suggestions that need one tap.
 * A rule lists the evidence levels it accepts, so Finance (nothing to verify,
 * the game never reads accounts) accepts only an explicit self-report.
 */
export function completionDecision(input: {
  evidence: EvidenceLevel;
  /** The statement was explicit ("I did it"), not inferred from context. */
  explicit: boolean;
  /** The quest already completed for this game day or payday. Once-only. */
  alreadyCompleted: boolean;
  allowed: readonly EvidenceLevel[];
}): CompletionDecision {
  if (input.alreadyCompleted) return { action: 'none', pays: false, reason: 'Already completed. A repeat or second source pays 0.' };
  if (!input.allowed.includes(input.evidence)) {
    return { action: 'none', pays: false, reason: `This rule does not accept ${input.evidence} evidence.` };
  }
  if (input.evidence === 'verified') return { action: 'auto_complete', pays: true, reason: 'Verified data.' };
  if (input.evidence === 'assigner_confirmed') return { action: 'auto_complete', pays: true, reason: 'Confirmed by the assigner.' };
  if (input.evidence === 'self_reported' && input.explicit) {
    return { action: 'auto_complete', pays: true, reason: 'Explicit self-report.' };
  }
  return { action: 'one_tap_confirm', pays: false, reason: 'Not explicit or not verified. One tap to confirm.' };
}
