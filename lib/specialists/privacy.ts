/**
 * Minimal-data lint for anything a specialist writes: titles, purpose copy,
 * memory. Fails closed on currency, 4+ digit runs (same as _st_text_ok),
 * issuer or institution names, account words, and clinical or patient/staff
 * words. Tests run it over every rule, seed and adaptation output.
 */
const BLOCKED: readonly RegExp[] = [
  /\$/,
  /\d{4,}/,
  /\d[\d,]*\.\d{2}\b/,
  /\b\d{1,3}(,\d{3})+\b/,
  /\busd\b|\bdollars?\b/i,
  /\bbalance\b|\baccount (number|no)\b|\bacct\b|\brouting\b|\biban\b/i,
  /\b(citi|chase|bofa|bank of america|savor|amex|american express|discover|visa|mastercard|capital one|wells fargo|walmart|monarch|401\(?k\)?)\b/i,
  /\b(patient|rx|prescription|diagnos\w*|medication dose|staff name|employee)\b/i,
  /\b(gambl\w*|casino|betting)\b/i,
];

export function privacyViolations(text: string): string[] {
  return BLOCKED.filter((pattern) => pattern.test(text)).map((pattern) => pattern.source);
}

export function isMinimalText(text: string): boolean {
  return privacyViolations(text).length === 0;
}
