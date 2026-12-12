import { GEAR_SLOTS, isSlotUnlocked, ownedItemsForSlot, type GearSlot, type GearSlotKey } from '../gearSlots';

export type GearSlotState = 'locked' | 'empty' | 'equipped' | 'new';

export type GearSlotView = {
  key: GearSlotKey;
  label: string;
  state: GearSlotState;
  unlocked: boolean;
  unlockLevel: number;
  /** What sits under the icon: "Lv 5" while locked, otherwise the slot name. */
  caption: string;
  /** What is worn there ("Empty" when nothing). For screen readers and the equip flow. */
  itemName: string;
  /** True when an owned item is waiting to be equipped. */
  isNew: boolean;
};

/**
 * One view per approved slot, in display order.
 * `itemNames` is what is worn per slot (already resolved, with starter items).
 * An owned item that is not equipped marks its slot "new", even while the slot is still locked.
 */
export function gearRowView(input: {
  level: number | null;
  ownedItemIds: readonly string[] | null | undefined;
  equippedItemIds: readonly string[] | null | undefined;
  itemNames: Partial<Record<GearSlotKey, string>>;
}): GearSlotView[] {
  return GEAR_SLOTS.map((slot: GearSlot) => {
    const unlocked = isSlotUnlocked(input.level, slot.key);
    const waiting = ownedItemsForSlot(input.ownedItemIds, slot.key).some((id) => !input.equippedItemIds?.includes(id));
    const name = input.itemNames[slot.key];
    const state: GearSlotState = waiting ? 'new' : !unlocked ? 'locked' : name ? 'equipped' : 'empty';
    return {
      key: slot.key,
      label: slot.label,
      state,
      unlocked,
      unlockLevel: slot.unlockLevel,
      caption: unlocked ? slot.label : `Lv ${slot.unlockLevel}`,
      itemName: name ?? 'Empty',
      isNew: waiting,
    };
  });
}
