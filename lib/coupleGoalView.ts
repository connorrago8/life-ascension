export type GoalStepView = {
  id: string;
  position: number;
  title: string;
  state: 'done' | 'next' | 'locked';
  lockReason: string | null;
  myDone: boolean;
  partnerDone: boolean;
};

export type GoalView = {
  id: string;
  templateKey: string | null;
  title: string;
  rewardText: string | null;
  targetDate: string | null;
  status: string;
  completedAt: string | null;
  done: number;
  total: number;
  steps: GoalStepView[];
};

function step(value: unknown): GoalStepView | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.title !== 'string') return null;
  const state = row.state === 'done' || row.state === 'next' || row.state === 'locked' ? row.state : 'locked';
  return {
    id: row.id,
    position: typeof row.position === 'number' ? row.position : 0,
    title: row.title,
    state,
    lockReason: typeof row.lockReason === 'string' ? row.lockReason : null,
    myDone: row.myDone === true,
    partnerDone: row.partnerDone === true,
  };
}

export function parseGoalsBoard(value: unknown): GoalView[] {
  const goals = value && typeof value === 'object' ? (value as { goals?: unknown }).goals : null;
  if (!Array.isArray(goals)) return [];
  return goals.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.title !== 'string') return [];
    const steps = Array.isArray(row.steps) ? row.steps.flatMap((entry) => {
      const parsed = step(entry);
      return parsed ? [parsed] : [];
    }) : [];
    return [{
      id: row.id,
      templateKey: typeof row.templateKey === 'string' ? row.templateKey : null,
      title: row.title,
      rewardText: typeof row.rewardText === 'string' ? row.rewardText : null,
      targetDate: typeof row.targetDate === 'string' ? row.targetDate : null,
      status: typeof row.status === 'string' ? row.status : 'active',
      completedAt: typeof row.completedAt === 'string' ? row.completedAt : null,
      done: typeof row.done === 'number' ? row.done : 0,
      total: typeof row.total === 'number' ? row.total : steps.length,
      steps,
    }];
  });
}
