import { CREATOR_GATE_ENABLED } from './featureFlags.ts';

export const APPEARANCE_KINDS = ['body', 'skin', 'hair_cut', 'hair_color', 'eye_shape', 'iris', 'face', 'brow', 'nose', 'mouth', 'outfit'] as const;
export type AppearanceKind = (typeof APPEARANCE_KINDS)[number];
export type Appearance = Record<AppearanceKind, string>;

export const LEGACY_APPEARANCE: Appearance = {
  body: 'legacy_original', skin: 'legacy_original', hair_cut: 'legacy_original', hair_color: 'legacy_original',
  eye_shape: 'legacy_original', iris: 'legacy_original', face: 'legacy_original', brow: 'legacy_original',
  nose: 'legacy_original', mouth: 'legacy_original', outfit: 'legacy_original',
};

export const READY_KEYS: Record<AppearanceKind, readonly string[]> = {
  body: ['legacy_original'],
  skin: ['legacy_original', 'porcelain_neutral', 'light_warm', 'light_olive', 'medium_golden', 'medium_neutral', 'deep_warm', 'deep_cool', 'very_deep_neutral'],
  hair_cut: ['legacy_original'],
  hair_color: ['legacy_original', 'black', 'espresso', 'chestnut', 'auburn', 'ash_brown', 'dark_blonde', 'silver', 'vivid_magenta'],
  eye_shape: ['legacy_original'],
  iris: ['legacy_original', 'brown', 'hazel', 'green', 'blue', 'gray', 'violet_accent'],
  face: ['legacy_original'],
  brow: ['legacy_original'],
  nose: ['legacy_original'],
  mouth: ['legacy_original'],
  outfit: ['legacy_original'],
};

export const OPTION_COUNTS: Record<AppearanceKind, number> = {
  body: 7, skin: 9, hair_cut: 9, hair_color: 9, eye_shape: 5, iris: 7, face: 5, brow: 4, nose: 4, mouth: 4, outfit: 5,
};

export const CREATOR_COPY = {
  introTitle: 'Shape your hero.',
  introBody: "A character for the life you're building.",
  currentLook: 'Your current look is already selected.',
  bodyTitle: 'Choose a build.',
  bodyBody: 'Every shape belongs in this world.',
  skinTitle: 'Choose a skin tone.',
  skinBody: 'Appearance only. No effect on XP.',
  hairTitle: 'Choose your hair.',
  hairBody: 'Earned hair gear remains in Wardrobe.',
  faceTitle: 'Choose your features.',
  faceBody: 'These can be changed later.',
  outfitTitle: 'Choose your starting look.',
  outfitBody: "Starter clothing doesn't replace earned gear.",
  reviewTitle: 'Your hero, your way.',
  revealTitle: 'Your hero is ready.',
  revealBody: 'Your story continues.',
  moreStyles: 'More styles are on the way.',
  saveFail: "Appearance didn't save. Your previous look is unchanged. Try again.",
  uncertain: "We couldn't confirm the change. Check your character before retrying.",
  asset: "That style isn't ready on this device. Choose another or try again.",
  conflict: 'Your character changed elsewhere. Review the latest look before saving.',
  success: 'Appearance saved.',
  refineTitle: 'Edit Appearance',
  saveChanges: 'Save Changes',
  discard: 'Discard Changes',
  refineNote: "Changes won't affect your progress.",
  step: 'Step {n} of 6',
};

export const SKIN_PALETTE: Record<string, [string, string, string]> = {
  porcelain_neutral: ['#f3d9c6', '#e2bfa6', '#b98f78'],
  light_warm: ['#ecc4a0', '#d8a67c', '#a97a58'],
  light_olive: ['#dcb98a', '#c49e6c', '#957248'],
  medium_golden: ['#d9a066', '#c08a4e', '#8a5a30'],
  medium_neutral: ['#c79a78', '#b0845f', '#7d583c'],
  deep_warm: ['#a8714a', '#8f5a38', '#62391f'],
  deep_cool: ['#8a5a46', '#724633', '#4a2b1f'],
  very_deep_neutral: ['#6a4331', '#55341f', '#36200f'],
};

export const HAIR_PALETTE: Record<string, [string, string]> = {
  black: ['#101218', '#2e3446'],
  espresso: ['#2a1a12', '#46301f'],
  chestnut: ['#5a3420', '#7b4c30'],
  auburn: ['#6b2a1a', '#8f4228'],
  ash_brown: ['#5b5148', '#7a6e63'],
  dark_blonde: ['#9a7a3c', '#c0a05a'],
  silver: ['#b9bdc6', '#dde0e8'],
  vivid_magenta: ['#a0127f', '#ff2bd6'],
};

export const IRIS_PALETTE: Record<string, string> = {
  brown: '#7a4a2a', hazel: '#8a6a2a', green: '#2f8f5a', blue: '#2f6fd0', gray: '#8c94a3', violet_accent: '#8f4bff',
};

export function validateAppearance(appearance: Partial<Appearance>): string | null {
  for (const kind of APPEARANCE_KINDS) {
    const key = appearance[kind];
    if (!key || !READY_KEYS[kind].includes(key)) return CREATOR_COPY.asset;
  }
  return null;
}

export function parseDraft(raw: string | null, serverRevision: number): { appearance: Appearance; revision: number } | { conflict: true } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { appearance?: Partial<Appearance>; revision?: number };
    if (!parsed.appearance || typeof parsed.revision !== 'number') return null;
    if (parsed.revision !== serverRevision) return { conflict: true };
    return { appearance: { ...LEGACY_APPEARANCE, ...parsed.appearance }, revision: parsed.revision };
  } catch {
    return null;
  }
}

export function shouldGate(input: { completed: boolean | null; path: string; enabled?: boolean }): boolean {
  const enabled = input.enabled ?? CREATOR_GATE_ENABLED;
  if (!enabled) return false;
  if (input.completed == null || input.completed) return false;
  const path = input.path;
  if (path.startsWith('/create-hero') || path.startsWith('/api') || path.startsWith('/login') || path.startsWith('/auth') || path.startsWith('/play/crypt')) return false;
  return true;
}

export const APPEARANCE_LABELS: Record<AppearanceKind, string> = {
  body: 'Body', skin: 'Skin tone', hair_cut: 'Hair style', hair_color: 'Hair color',
  eye_shape: 'Eye shape', iris: 'Eye color', face: 'Face shape', brow: 'Eyebrows',
  nose: 'Nose', mouth: 'Mouth', outfit: 'Outfit',
};

export type AppearanceState = {
  revision: number;
  completed: boolean;
  appearance: Appearance;
  options: Record<AppearanceKind, { key: string; label: string }[]>;
};

/** The server's reviewed options and current revision are authoritative for both accounts. */
export function appearanceSaveInput(state: AppearanceState, draft: Appearance) {
  if (!Number.isInteger(state.revision) || state.revision < 0) return null;
  if (APPEARANCE_KINDS.some((kind) => !state.options[kind]?.some((option) => option.key === draft[kind]))) return null;
  return { p_appearance: draft, p_expected_revision: state.revision };
}
