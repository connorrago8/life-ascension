import { paidAiEnabled } from './config.ts';

/**
 * External lookups stay closed until the caller is signed in, the hourly
 * budget has been read, and that budget still has room. Paid AI also needs
 * NUTRITION_PAID_AI=1. A missing budget check fails closed.
 */
export function nutritionRequestGate(input: {
  userId: string | null;
  budgetAllowed: boolean | null;
  paidAi?: boolean;
}): { status: 200 | 401 | 429 | 503; fdc: boolean; ai: boolean } {
  if (!input.userId) return { status: 401, fdc: false, ai: false };
  if (input.budgetAllowed === null) return { status: 503, fdc: false, ai: false };
  if (!input.budgetAllowed) return { status: 429, fdc: false, ai: false };
  return { status: 200, fdc: true, ai: input.paidAi === true };
}

export function externalNutritionEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return paidAiEnabled(env);
}
