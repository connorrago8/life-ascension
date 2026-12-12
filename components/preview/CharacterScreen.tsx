'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { PREVIEW_CATALOG, catalogItem } from '../../lib/preview/catalog';
import { homeCharacterModel } from '../../lib/preview/characterRender';
import { characterGearView, type AuthenticatedGearSnapshot, type CharacterEquipmentMode } from '../../lib/preview/characterGearView';
import { effectsForItems, formatGearEffects } from '../../lib/preview/equipmentEffects';
import { levelTitle, SAMPLE_PROGRESSION } from '../../lib/preview/progression';
import { GEAR_SLOTS, gearSlot, gearSlotForRendererSlot, isSlotUnlocked, ownedItemsForSlot, type GearSlot, type GearSlotKey } from '../../lib/gearSlots';
import { gearRowView } from '../../lib/character/gearRow';
import { GearRow } from '../character/GearRow';
import { GearSheet, type SheetItem } from '../character/GearSheet';
import { HomeCharacter } from './HomeCharacter';
import { starterItemForSlot } from '../../lib/starterLook';
import { usePreviewAppearance } from './usePreviewAppearance';

function boostsFor(id: string): string {
  return formatGearEffects(effectsForItems([id])) || 'No stat boosts';
}

/**
 * Character avatar and equipment. Preview mode equips local sample gear. Verified mode lists
 * only server-owned items and every change goes through onEquipItem, which calls
 * the owner-checked, level-gated server RPC; this component never grants items.
 * `renderHero` lets the Character route wrap the avatar in its hero header.
 */
export function CharacterScreen({
  displayName,
  hideSampleStats = false,
  equipmentMode = 'preview',
  verifiedGear,
  playerLevel,
  onEquipItem,
  armorBusy = false,
  renderHero,
}: {
  displayName?: string;
  hideSampleStats?: boolean;
  equipmentMode?: CharacterEquipmentMode;
  verifiedGear?: AuthenticatedGearSnapshot | null;
  /** Level derived from verified lifetime XP. Preview mode falls back to the sample level. */
  playerLevel?: number | null;
  onEquipItem?: (slot: GearSlotKey, itemId: string, equip: boolean) => void;
  armorBusy?: boolean;
  renderHero?: (avatar: ReactNode) => ReactNode;
} = {}) {
  const { appearance, equipmentIds, equip, unequip } = usePreviewAppearance();
  const gearView = characterGearView(equipmentMode, appearance, verifiedGear);
  const visibleAppearance = displayName ? { ...gearView.appearance, name: displayName } : gearView.appearance;
  const base = SAMPLE_PROGRESSION;
  // Preview uses the sample level shown in its level line; real accounts use verified XP only.
  const level = gearView.canChange ? base.level : (playerLevel ?? null);
  const serverEquip = gearView.source === 'verified' && Boolean(verifiedGear) && Boolean(onEquipItem);
  const interactive = gearView.canChange || serverEquip;
  const [selectedSlot, setSelectedSlot] = useState<GearSlotKey | null>(null);
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);

  const closeSheet = useCallback(() => {
    setSelectedSlot(null);
    const target = returnFocusRef.current;
    if (target) window.requestAnimationFrame(() => target.focus());
  }, []);

  function equippedInSlot(slot: GearSlot) {
    if (!slot.rendererSlot) return null;
    return gearView.appearance.equipment.find((entry) => entry.slot === slot.rendererSlot) ?? null;
  }

  function sheetItems(key: GearSlotKey): SheetItem[] {
    if (gearView.canChange) {
      return PREVIEW_CATALOG.filter((item) => item.category === 'equipment' && gearSlotForRendererSlot(item.slot) === key)
        .map((item) => ({ id: item.id, name: item.name, boosts: boostsFor(item.id), equipped: equipmentIds.includes(item.id) }));
    }
    if (!serverEquip) return [];
    return ownedItemsForSlot(verifiedGear?.ownedItemIds, key).map((id) => ({
      id,
      name: catalogItem(id)?.name ?? id,
      boosts: boostsFor(id),
      equipped: verifiedGear?.equippedItemIds.includes(id) === true,
    }));
  }

  function chooseItem(key: GearSlotKey, itemId: string, nextEquipped: boolean) {
    if (!isSlotUnlocked(level, key)) return;
    if (gearView.canChange) {
      if (nextEquipped) equip(itemId); else unequip(itemId);
    } else if (serverEquip) {
      onEquipItem?.(key, itemId, nextEquipped);
    }
    closeSheet();
  }

  // An empty Weapon/Armor slot wears its default Rusty item (0 stats), never "Empty".
  const itemNames: Partial<Record<GearSlotKey, string>> = {};
  for (const slot of GEAR_SLOTS) {
    const name = equippedInSlot(slot)?.name ?? starterItemForSlot(slot.key)?.name;
    if (name) itemNames[slot.key] = name;
  }
  const slotViews = gearRowView({
    level,
    ownedItemIds: serverEquip ? verifiedGear?.ownedItemIds : null,
    equippedItemIds: serverEquip ? verifiedGear?.equippedItemIds : null,
    itemNames,
  });

  const selected = selectedSlot ? gearSlot(selectedSlot) : null;
  const items = selected ? sheetItems(selected.key) : [];
  const wornItem = items.find((item) => item.equipped) ?? null;
  const selectedStarter = selected && !wornItem ? starterItemForSlot(selected.key) : null;

  const avatar = (
    <div className="character-avatar" aria-label="Full-body front-facing adventurer">
      <HomeCharacter model={homeCharacterModel(visibleAppearance)} idPrefix="character" beltPreviewStage={gearView.beltStage} />
    </div>
  );

  return (
    <div className="preview-screen character-preview character-equipment-screen">
      {renderHero ? renderHero(avatar) : (
        <header className="character-header">
          {/* The signed-in route already titles the page with the player's name; show it once. */}
          <div>{displayName ? null : <h1 className="status-name">{gearView.appearance.name}</h1>}{/* Sample level title belongs to the standalone demo only; the Character route shows the real Lv bar. */}{!displayName && gearView.canChange && <p className="level-line">{levelTitle(base)}</p>}</div>
          <section className="character-loadout-stage char-demo-stage" aria-label={gearView.canChange ? 'Equipped character and gear preview' : gearView.source === 'verified' ? 'Server-verified equipped character' : 'Character with unverified equipment hidden'}>{avatar}</section>
        </header>
      )}
      <GearRow views={slotViews} interactive={interactive} busy={armorBusy} expandedSlot={selectedSlot}
        onOpen={(key, trigger) => { returnFocusRef.current = trigger; setSelectedSlot(key); }} />
      <p className="character-gear-note" role={gearView.canChange ? undefined : 'status'}>
        {gearView.canChange
          ? 'Tap an equipment slot to see what you can equip. Gear changes update your character.'
          : serverEquip
            ? (armorBusy ? 'Saving equipment…' : 'Tap a slot to equip.')
            : 'Equipment is not yet verified for this account. Preview items are hidden and cannot be equipped.'}
      </p>
      {interactive && selected ? (
        <GearSheet slot={selected} items={items} starter={selectedStarter} wornItem={wornItem} busy={armorBusy}
          onChoose={(itemId, equipItem) => chooseItem(selected.key, itemId, equipItem)} onClose={closeSheet} />
      ) : null}
      {gearView.canChange && !hideSampleStats && <section className="character-stats" aria-label="Sample character attributes">
        <span>STR <strong>{base.strength}</strong></span><span>AGI <strong>{base.agility}</strong></span>
        <span>INT <strong>{base.intelligence}</strong></span><span>END <strong>{base.endurance}</strong></span>
        <span>LCK <strong>{base.luck}</strong></span>
      </section>}
    </div>
  );
}
