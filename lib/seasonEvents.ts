import type { Rarity } from "./cosmeticRarity.ts";

export const SEASON_EVENTS = [
  { key: "frostbound_lanterns", ord: 1, name: "Frostbound Lanterns", month: 1, theme: "cyan frost on obsidian streets", id: "evt-frostbound-lantern", label: "Frostbound Lantern", legacySlot: "held", wearSlot: "held", rarity: "rare" },
  { key: "midnight_signals", ord: 2, name: "Midnight Signals", month: 2, theme: "magenta signal glyphs over charcoal rooftops", id: "evt-signal-thread-scarf", label: "Signal Thread Scarf", legacySlot: "scarf", wearSlot: "neckwear", rarity: "rare" },
  { key: "rift_awakening", ord: 3, name: "Rift Awakening", month: 3, theme: "aged-gold fractures in dark ancient stone", id: "evt-riftglass-brooch", label: "Riftglass Brooch", legacySlot: "face", wearSlot: "face_jewelry", rarity: "epic" },
  { key: "stormwalk", ord: 4, name: "Stormwalk", month: 4, theme: "cyan rain and slate thunderclouds", id: "evt-stormstep-boots", label: "Stormstep Boots", legacySlot: "boots", wearSlot: "feet", rarity: "rare" },
  { key: "thornlight", ord: 5, name: "Thornlight", month: 5, theme: "black vines and gold-lit buds", id: "evt-thornlight-circlet", label: "Thornlight Circlet", legacySlot: "head", wearSlot: "headwear", rarity: "epic" },
  { key: "solstice_circuit", ord: 6, name: "Solstice Circuit", month: 6, theme: "neon circuitry beneath midnight sky", id: "evt-solstice-wristguards", label: "Solstice Wristguards", legacySlot: "gloves", wearSlot: "hands", rarity: "rare" },
  { key: "ember_parade", ord: 7, name: "Ember Parade", month: 7, theme: "ember banners and dark city walls", id: "evt-embertrail-cloak", label: "Embertrail Cloak", legacySlot: "back", wearSlot: "back", rarity: "epic" },
  { key: "night_market", ord: 8, name: "Night Market", month: 8, theme: "rain-slick stone and gold-lit stalls", id: "evt-market-runner-satchel", label: "Market Runner Satchel", legacySlot: "hip", wearSlot: "utility", rarity: "rare" },
  { key: "wayfinders_passage", ord: 9, name: "Wayfinder's Passage", month: 9, theme: "star maps and shadowed arches", id: "evt-wayfinders-lens", label: "Wayfinder's Lens", legacySlot: "face", wearSlot: "eyes", rarity: "epic" },
  { key: "veilfall", ord: 10, name: "Veilfall", month: 10, theme: "obsidian fog and restrained magenta runes", id: "evt-veilfall-mantle", label: "Veilfall Mantle", legacySlot: "jacket", wearSlot: "outerwear", rarity: "legendary" },
  { key: "lanternkeepers", ord: 11, name: "Lanternkeepers", month: 11, theme: "aged-gold pools of lantern light", id: "evt-keepers-lantern", label: "Keeper's Lantern", legacySlot: "held", wearSlot: "held", rarity: "epic" },
  { key: "long_night", ord: 12, name: "Long Night", month: 12, theme: "silver moonlight and cyan constellations", id: "evt-longnight-aura", label: "Longnight Aura", legacySlot: "aura", wearSlot: "aura", rarity: "legendary" },
] as const;
export const SEASON_QUESTS = [
  { key: "frostbound_lanterns_1", eventKey: "frostbound_lanterns", ord: 1, role: "connor_solo", title: "Light a quiet corner", flavor: "A small step through the season." },
  { key: "frostbound_lanterns_2", eventKey: "frostbound_lanterns", ord: 2, role: "connor_solo", title: "Take an evening walk", flavor: "One quiet victory at a time." },
  { key: "frostbound_lanterns_3", eventKey: "frostbound_lanterns", ord: 3, role: "izzy_own", title: "Choose a warm ritual", flavor: "Her chapter, her choice." },
  { key: "frostbound_lanterns_4", eventKey: "frostbound_lanterns", ord: 4, role: "izzy_activity", title: "Prepare a cozy nook", flavor: "Log what truly happened." },
  { key: "frostbound_lanterns_5", eventKey: "frostbound_lanterns", ord: 5, role: "couple", title: "Share a lantern-lit conversation", flavor: "Make one memory together." },
  { key: "midnight_signals_1", eventKey: "midnight_signals", ord: 1, role: "connor_solo", title: "Decode a song", flavor: "A small step through the season." },
  { key: "midnight_signals_2", eventKey: "midnight_signals", ord: 2, role: "connor_solo", title: "Tidy a digital corner", flavor: "One quiet victory at a time." },
  { key: "midnight_signals_3", eventKey: "midnight_signals", ord: 3, role: "izzy_own", title: "Write a note to yourself", flavor: "Her chapter, her choice." },
  { key: "midnight_signals_4", eventKey: "midnight_signals", ord: 4, role: "izzy_activity", title: "Create a tiny playlist", flavor: "Log what truly happened." },
  { key: "midnight_signals_5", eventKey: "midnight_signals", ord: 5, role: "couple", title: "Trade favorite tracks", flavor: "Make one memory together." },
  { key: "rift_awakening_1", eventKey: "rift_awakening", ord: 1, role: "connor_solo", title: "Map your next step", flavor: "A small step through the season." },
  { key: "rift_awakening_2", eventKey: "rift_awakening", ord: 2, role: "connor_solo", title: "Finish a lingering task", flavor: "One quiet victory at a time." },
  { key: "rift_awakening_3", eventKey: "rift_awakening", ord: 3, role: "izzy_own", title: "Name a personal goal", flavor: "Her chapter, her choice." },
  { key: "rift_awakening_4", eventKey: "rift_awakening", ord: 4, role: "izzy_activity", title: "Organize a shelf", flavor: "Log what truly happened." },
  { key: "rift_awakening_5", eventKey: "rift_awakening", ord: 5, role: "couple", title: "Sketch a future plan", flavor: "Make one memory together." },
  { key: "stormwalk_1", eventKey: "stormwalk", ord: 1, role: "connor_solo", title: "Walk safely in the rain", flavor: "A small step through the season." },
  { key: "stormwalk_2", eventKey: "stormwalk", ord: 2, role: "connor_solo", title: "Stretch indoors", flavor: "One quiet victory at a time." },
  { key: "stormwalk_3", eventKey: "stormwalk", ord: 3, role: "izzy_own", title: "Choose a calm task", flavor: "Her chapter, her choice." },
  { key: "stormwalk_4", eventKey: "stormwalk", ord: 4, role: "izzy_activity", title: "Reset a rainy-day space", flavor: "Log what truly happened." },
  { key: "stormwalk_5", eventKey: "stormwalk", ord: 5, role: "couple", title: "Share a rain soundtrack", flavor: "Make one memory together." },
  { key: "thornlight_1", eventKey: "thornlight", ord: 1, role: "connor_solo", title: "Notice a new outdoor detail", flavor: "A small step through the season." },
  { key: "thornlight_2", eventKey: "thornlight", ord: 2, role: "connor_solo", title: "Care for a plant", flavor: "One quiet victory at a time." },
  { key: "thornlight_3", eventKey: "thornlight", ord: 3, role: "izzy_own", title: "Choose a creative project", flavor: "Her chapter, her choice." },
  { key: "thornlight_4", eventKey: "thornlight", ord: 4, role: "izzy_activity", title: "Arrange a small display", flavor: "Log what truly happened." },
  { key: "thornlight_5", eventKey: "thornlight", ord: 5, role: "couple", title: "Take a slow walk", flavor: "Make one memory together." },
  { key: "solstice_circuit_1", eventKey: "solstice_circuit", ord: 1, role: "connor_solo", title: "Practice a skill", flavor: "A small step through the season." },
  { key: "solstice_circuit_2", eventKey: "solstice_circuit", ord: 2, role: "connor_solo", title: "Make something by hand", flavor: "One quiet victory at a time." },
  { key: "solstice_circuit_3", eventKey: "solstice_circuit", ord: 3, role: "izzy_own", title: "Choose a learning goal", flavor: "Her chapter, her choice." },
  { key: "solstice_circuit_4", eventKey: "solstice_circuit", ord: 4, role: "izzy_activity", title: "Try a short craft", flavor: "Log what truly happened." },
  { key: "solstice_circuit_5", eventKey: "solstice_circuit", ord: 5, role: "couple", title: "Teach one another a skill", flavor: "Make one memory together." },
  { key: "ember_parade_1", eventKey: "ember_parade", ord: 1, role: "connor_solo", title: "Take a sunset photo", flavor: "A small step through the season." },
  { key: "ember_parade_2", eventKey: "ember_parade", ord: 2, role: "connor_solo", title: "Refresh your space", flavor: "One quiet victory at a time." },
  { key: "ember_parade_3", eventKey: "ember_parade", ord: 3, role: "izzy_own", title: "Choose a summer ritual", flavor: "Her chapter, her choice." },
  { key: "ember_parade_4", eventKey: "ember_parade", ord: 4, role: "izzy_activity", title: "Prepare a cool drink", flavor: "Log what truly happened." },
  { key: "ember_parade_5", eventKey: "ember_parade", ord: 5, role: "couple", title: "Share a summer evening", flavor: "Make one memory together." },
  { key: "night_market_1", eventKey: "night_market", ord: 1, role: "connor_solo", title: "Explore a free local spot", flavor: "A small step through the season." },
  { key: "night_market_2", eventKey: "night_market", ord: 2, role: "connor_solo", title: "Organize your favorites", flavor: "One quiet victory at a time." },
  { key: "night_market_3", eventKey: "night_market", ord: 3, role: "izzy_own", title: "Choose a simple outing", flavor: "Her chapter, her choice." },
  { key: "night_market_4", eventKey: "night_market", ord: 4, role: "izzy_activity", title: "Make a snack at home", flavor: "Log what truly happened." },
  { key: "night_market_5", eventKey: "night_market", ord: 5, role: "couple", title: "Host an at-home market", flavor: "Make one memory together." },
  { key: "wayfinders_passage_1", eventKey: "wayfinders_passage", ord: 1, role: "connor_solo", title: "Plan a new route", flavor: "A small step through the season." },
  { key: "wayfinders_passage_2", eventKey: "wayfinders_passage", ord: 2, role: "connor_solo", title: "Read something new", flavor: "One quiet victory at a time." },
  { key: "wayfinders_passage_3", eventKey: "wayfinders_passage", ord: 3, role: "izzy_own", title: "Choose an adventure", flavor: "Her chapter, her choice." },
  { key: "wayfinders_passage_4", eventKey: "wayfinders_passage", ord: 4, role: "izzy_activity", title: "Sort a travel drawer", flavor: "Log what truly happened." },
  { key: "wayfinders_passage_5", eventKey: "wayfinders_passage", ord: 5, role: "couple", title: "Draw a shared dream map", flavor: "Make one memory together." },
  { key: "veilfall_1", eventKey: "veilfall", ord: 1, role: "connor_solo", title: "Create a shadow silhouette", flavor: "A small step through the season." },
  { key: "veilfall_2", eventKey: "veilfall", ord: 2, role: "connor_solo", title: "Tell a short story", flavor: "One quiet victory at a time." },
  { key: "veilfall_3", eventKey: "veilfall", ord: 3, role: "izzy_own", title: "Choose an autumn ritual", flavor: "Her chapter, her choice." },
  { key: "veilfall_4", eventKey: "veilfall", ord: 4, role: "izzy_activity", title: "Decorate a dark corner", flavor: "Log what truly happened." },
  { key: "veilfall_5", eventKey: "veilfall", ord: 5, role: "couple", title: "Share a mystery story", flavor: "Make one memory together." },
  { key: "lanternkeepers_1", eventKey: "lanternkeepers", ord: 1, role: "connor_solo", title: "Check your lantern kit", flavor: "A small step through the season." },
  { key: "lanternkeepers_2", eventKey: "lanternkeepers", ord: 2, role: "connor_solo", title: "Clear a little clutter", flavor: "One quiet victory at a time." },
  { key: "lanternkeepers_3", eventKey: "lanternkeepers", ord: 3, role: "izzy_own", title: "Choose a gratitude ritual", flavor: "Her chapter, her choice." },
  { key: "lanternkeepers_4", eventKey: "lanternkeepers", ord: 4, role: "izzy_activity", title: "Write a thank-you note", flavor: "Log what truly happened." },
  { key: "lanternkeepers_5", eventKey: "lanternkeepers", ord: 5, role: "couple", title: "Name a shared highlight", flavor: "Make one memory together." },
  { key: "long_night_1", eventKey: "long_night", ord: 1, role: "connor_solo", title: "Reflect on the year", flavor: "A small step through the season." },
  { key: "long_night_2", eventKey: "long_night", ord: 2, role: "connor_solo", title: "Organize a keepsake", flavor: "One quiet victory at a time." },
  { key: "long_night_3", eventKey: "long_night", ord: 3, role: "izzy_own", title: "Choose a restful ritual", flavor: "Her chapter, her choice." },
  { key: "long_night_4", eventKey: "long_night", ord: 4, role: "izzy_activity", title: "Create a winter scene", flavor: "Log what truly happened." },
  { key: "long_night_5", eventKey: "long_night", ord: 5, role: "couple", title: "Make a year-end memory", flavor: "Make one memory together." },
] as const;

export type SeasonEvent = (typeof SEASON_EVENTS)[number];
export type SeasonQuest = (typeof SEASON_QUESTS)[number];

export function chicagoInstant(year: number, month: number, day: number, hour: number, minute: number): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hourPart = map.hour === "24" ? 0 : Number(map.hour);
  const asUtc = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), hourPart, Number(map.minute));
  return new Date(guess.getTime() - (asUtc - guess.getTime()));
}

export function eventWindow(month: number, year: number): { start: Date; end: Date } {
  return {
    start: chicagoInstant(year, month, 5, 5, 0),
    end: chicagoInstant(year, month, 19, 5, 0),
  };
}

export function eventAt(instant: Date): { key: string; year: number } | null {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(instant);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const year = Number(map.year);
  const month = Number(map.month);
  const event = SEASON_EVENTS.find((row) => row.month === month);
  if (!event) return null;
  const window = eventWindow(month, year);
  if (instant < window.start || instant >= window.end) return null;
  return { key: event.key, year };
}

export function inEventWindow(instant: Date, month: number, year: number): boolean {
  const window = eventWindow(month, year);
  return instant >= window.start && instant < window.end;
}

export const EVENT_RARITY: Record<string, Rarity> = Object.fromEntries(
  SEASON_EVENTS.map((event) => [event.id, event.rarity]),
) as Record<string, Rarity>;
