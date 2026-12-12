/** Fixed particle layouts for the completion sparkle and confetti. Deterministic on purpose: the same
 * celebration always looks the same, and nothing here draws a random number. */

export type Particle = { angle: number; distance: number; delay: number; tone: 'cyan' | 'magenta' | 'gold' };

const TONES: Particle['tone'][] = ['cyan', 'gold', 'magenta'];

export function burstParticles(level: 'sparkle' | 'room' | 'board'): Particle[] {
  const count = level === 'sparkle' ? 8 : level === 'room' ? 16 : 28;
  const reach = level === 'sparkle' ? 34 : level === 'room' ? 70 : 110;
  return Array.from({ length: count }, (_, index) => ({
    angle: Math.round((360 / count) * index),
    distance: Math.round(reach * (index % 2 === 0 ? 1 : 0.62)),
    delay: (index % 4) * 40,
    tone: TONES[index % TONES.length],
  }));
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
