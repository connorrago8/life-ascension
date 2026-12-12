import type { GearSlotView } from '../../lib/character/gearRow';
import { slotLockText, type GearSlotKey } from '../../lib/gearSlots';
import { GearIcon, LockBadge } from './GearIcon';

type Props = {
  views: readonly GearSlotView[];
  /** Whether unlocked slots open the equip flow. */
  interactive: boolean;
  busy: boolean;
  expandedSlot: GearSlotKey | null;
  onOpen: (slot: GearSlotKey, trigger: HTMLButtonElement) => void;
};

/** One compact row of six gear slots. Tapping an unlocked slot opens the existing equip flow. */
export function GearRow({ views, interactive, busy, expandedSlot, onOpen }: Props) {
  return (
    <ul className="char-gear-row" aria-label="Equipment">
      {views.map((view) => {
        const cls = `char-gear char-gear-${view.state}`;
        const fresh = view.isNew ? <span className="char-gear-new" aria-hidden="true">NEW</span> : null;
        if (!view.unlocked) {
          return (
            <li key={view.key}>
              <div className={`${cls} char-gear-static`} role="group" data-slot={view.key} data-state={view.state}
                aria-label={`${view.label}: locked. ${slotLockText(view.key)}${view.isNew ? '. New item earned' : ''}`}>
                <span className="char-gear-tile"><GearIcon slot={view.key} /><LockBadge />{fresh}</span>
                <span className="char-gear-caption">{view.caption}</span>
              </div>
            </li>
          );
        }
        if (!interactive) {
          return (
            <li key={view.key}>
              <div className={`${cls} char-gear-static`} role="group" data-slot={view.key} data-state={view.state} aria-label={`${view.label}: ${view.itemName}`}>
                <span className="char-gear-tile"><GearIcon slot={view.key} />{fresh}</span>
                <span className="char-gear-caption">{view.caption}</span>
              </div>
            </li>
          );
        }
        return (
          <li key={view.key}>
            <button type="button" className={cls} data-slot={view.key} data-state={view.state}
              aria-label={`${view.label}: ${view.itemName}. Choose equipment`}
              aria-describedby={view.isNew ? `char-gear-new-${view.key}` : undefined}
              aria-haspopup="dialog" aria-expanded={expandedSlot === view.key} disabled={busy}
              onClick={(event) => onOpen(view.key, event.currentTarget)}>
              <span className="char-gear-tile"><GearIcon slot={view.key} />{fresh}</span>
              <span className="char-gear-caption">{view.caption}</span>
              {view.isNew && <span id={`char-gear-new-${view.key}`} className="sr-only">New item earned</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
