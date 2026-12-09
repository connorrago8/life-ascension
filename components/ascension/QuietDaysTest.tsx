'use client';

import { useEffect, useState } from 'react';

const statusText: Record<string, string> = {
  completed: 'Verified complete',
  recovered: 'Recovery complete',
  missed: 'Week closed without completion',
  waiting: 'Waiting for the first week to close',
  data_missing: 'Data missing',
  pending_verification: 'Pending verification',
};

type Result = { status: string; xp: number; tier: number; masteryTier: number };

export function QuietDaysTest({ ownerId }: { ownerId: string }) {
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/finance/treasury/quiet-days', { method: 'POST', signal: controller.signal })
      .then(async (response) => {
        if (response.ok) setResult(await response.json());
        else if (response.status === 503) setFailed(true);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [ownerId]);

  if (failed) return <p role="status">Quiet Days verification is temporarily unavailable.</p>;
  if (!result) return null;
  return (
    <div className="ascension-row" data-testid="quiet-days">
      <div>
        <strong>Quiet Days</strong>
        <span className="muted">{statusText[result.status]} · {result.xp} XP · Tier {result.tier} · Mastery {result.masteryTier}</span>
      </div>
    </div>
  );
}
