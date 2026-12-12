'use client';

import { useEffect, useRef } from 'react';
import type { GearSlot } from '../../lib/gearSlots';

export type SheetItem = { id: string; name: string; boosts: string; equipped: boolean };

type Props = {
  slot: GearSlot;
  items: readonly SheetItem[];
  starter: { id: string; name: string } | null;
  wornItem: SheetItem | null;
  busy: boolean;
  onChoose: (itemId: string, equip: boolean) => void;
  onClose: () => void;
};

/** The existing equip dialog: backdrop, focus trap, Escape to close. Unchanged behavior. */
export function GearSheet({ slot, items, starter, wornItem, busy, onChoose, onClose }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sheet = sheetRef.current;
    sheet?.querySelector<HTMLElement>('button:not([disabled])')?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab' || !sheet) return;
      const focusable = Array.from(sheet.querySelectorAll<HTMLElement>('button:not([disabled])'));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [slot.key, onClose]);

  return (
    <>
      <button type="button" className="sheet-backdrop gear-sheet-backdrop" aria-label="Close equipment choices" tabIndex={-1} onClick={onClose} />
      <div ref={sheetRef} className="quest-sheet gear-sheet" role="dialog" aria-modal="true" aria-labelledby="gear-sheet-title">
        <div className="sheet-handle" aria-hidden="true" />
        <p className="sheet-kicker">{slot.label}</p>
        <h2 id="gear-sheet-title">Choose {slot.label.toLowerCase()}</h2>
        {starter ? <p className="sheet-area gear-sheet-default" data-starter-item={starter.id}>{starter.name} equipped by default · No stat boosts</p> : null}
        {items.length === 0 ? (
          <p className="sheet-area gear-sheet-empty">{starter ? 'No other items for this slot yet' : 'No items for this slot yet'}</p>
        ) : (
          <ul className="gear-sheet-list">
            {items.map((item) => (
              <li key={item.id} className="gear-sheet-item">
                <span className="gear-sheet-item-text">
                  <span className="gear-sheet-item-name">{item.name}{item.equipped ? <small className="inventory-equipped-label"> · Equipped</small> : null}</span>
                  <span className="gear-sheet-boosts">{item.boosts}</span>
                </span>
                <button type="button" className="mini-action" disabled={item.equipped || busy}
                  aria-label={item.equipped ? `${item.name} equipped` : `Equip ${item.name}`}
                  onClick={() => onChoose(item.id, true)}>{item.equipped ? 'Equipped' : 'Equip'}</button>
              </li>
            ))}
          </ul>
        )}
        <div className="sheet-actions">
          {wornItem ? (
            <button type="button" className="sheet-ghost" disabled={busy}
              aria-label={`Unequip ${wornItem.name}`}
              onClick={() => onChoose(wornItem.id, false)}>Unequip {wornItem.name}</button>
          ) : null}
          <button type="button" className="sheet-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </>
  );
}
