import { GLOWS, IZZY_CONFIG, REWARD_LADDER, SCENES, STREAK_REWARDS, type GlowId, type LadderStep, type SceneId } from './config.ts';

/** The next ladder step above her level. Level 10 is always shown as a mystery with no details. */
export function nextReward(level: number): LadderStep | null {
  const step = REWARD_LADDER.find((row) => row.level > level) ?? null;
  if (!step) return null;
  if (step.level === IZZY_CONFIG.mysteryLevel) {
    return { level: step.level, rewards: [{ kind: 'mystery', label: 'Mystery reward', detail: 'Something special waits here. Keep going to find out.' }] };
  }
  return step;
}

/** Ladder rows safe to show to someone at this level: earned rows plus a disguised Level 10. */
export function visibleLadder(level: number): LadderStep[] {
  return REWARD_LADDER.map((step) => {
    if (step.level === IZZY_CONFIG.mysteryLevel && level < IZZY_CONFIG.mysteryLevel) {
      return { level: step.level, rewards: [{ kind: 'mystery' as const, label: 'Mystery reward', detail: 'Reach Level 10 to find out.' }] };
    }
    return step;
  });
}

export function unlockedScenes(level: number): SceneId[] {
  return SCENES.filter((scene) => level >= scene.level).map((scene) => scene.id);
}
export function unlockedGlows(level: number): GlowId[] {
  return GLOWS.filter((glow) => level >= glow.level).map((glow) => glow.id);
}
/** The best scene and glow she has earned, used unless she picked another earned one. */
export function defaultLook(level: number): { scene: SceneId; glow: GlowId } {
  const scenes = unlockedScenes(level);
  const glows = unlockedGlows(level);
  return { scene: scenes[scenes.length - 1] ?? 'alley', glow: glows[glows.length - 1] ?? 'none' };
}
export function pickLook(level: number, saved: { scene?: string; glow?: string } | null): { scene: SceneId; glow: GlowId } {
  const fallback = defaultLook(level);
  const scene = unlockedScenes(level).find((id) => id === saved?.scene) ?? fallback.scene;
  const glow = unlockedGlows(level).find((id) => id === saved?.glow) ?? fallback.glow;
  return { scene, glow };
}

export function streakReward(days: number) {
  const earned = STREAK_REWARDS.filter((row) => days >= row.days);
  const next = STREAK_REWARDS.find((row) => days < row.days) ?? null;
  return { earned, next, toNext: next ? next.days - days : 0 };
}

export function greeting(hour: number, name: string): string {
  const who = name || 'Izzy';
  if (hour < 5) return `Still up, ${who}?`;
  if (hour < 12) return `Good morning, ${who}`;
  if (hour < 17) return `Good afternoon, ${who}`;
  return `Good evening, ${who}`;
}
