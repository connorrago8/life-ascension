/**
 * Connor's personal setup: his payday schedule, finance briefing, Lights Out,
 * the Izzy labels and the Finance Director. Accounts that existed before
 * 2026-12-08 keep it (account_setup row). New accounts start clean.
 * If the flag table cannot be read, keep the existing behaviour (personal on).
 */
export type PersonalSetup = boolean | null;

export function personalSetupFrom(result: { data: { personal_setup?: boolean } | null; error: unknown }): boolean {
  if (result.error) return true;
  return result.data?.personal_setup === true;
}

/** Navigation label for the shared tab. */
export function togetherLabel(personal: PersonalSetup): string {
  return personal === false ? 'Together' : 'Izzy';
}

export function playNote(personal: PersonalSetup): string {
  return personal === false ? 'Your adventure' : "Connor's adventure";
}

/** Daily levers that only make sense on Connor's own account. */
export const PERSONAL_LEVERS = new Set(['money_move', 'izzy_moment']);

export function visibleLevers<T extends { key: string }>(levers: readonly T[], opts: { personal: PersonalSetup; companion: boolean }): T[] {
  const showPersonal = !opts.companion && opts.personal !== false;
  return levers.filter((lever) => showPersonal || !PERSONAL_LEVERS.has(lever.key));
}

/** Sections that only Connor's personal setup fills. Hidden for clean accounts when empty. */
export const PERSONAL_SECTIONS = new Set(['finance', 'pharmacy', 'health']);
