import type { WardrobeState } from '../../lib/wardrobeView';

const STATES = [
  ['all', 'All'],
  ['worn', 'Worn'],
  ['new', 'New'],
  ['unlocked', 'Unlocked'],
  ['locked', 'Locked'],
] as const;

export function WardrobeFilters({
  state,
  wearSlot,
  query,
  slots,
  onChange,
}: {
  state: 'all' | WardrobeState;
  wearSlot: string;
  query: string;
  slots: readonly { id: string; label: string }[];
  onChange: (next: { state: 'all' | WardrobeState; wearSlot: string; query: string }) => void;
}) {
  return (
    <div className="wardrobe-filters">
      <div role="group" aria-label="Wardrobe state">
        {STATES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="btn ghost"
            aria-pressed={state === value}
            onClick={() => onChange({ state: value, wearSlot, query })}
          >
            {label}
          </button>
        ))}
      </div>
      {slots.length > 0 && <label>
        Wear slot
        <select value={wearSlot} onChange={(event) => onChange({ state, wearSlot: event.target.value, query })}>
          <option value="">All slots</option>
          {slots.map((slot) => <option key={slot.id} value={slot.id}>{slot.label}</option>)}
        </select>
      </label>}
      <label>
        Search
        <input value={query} onChange={(event) => onChange({ state, wearSlot, query: event.target.value })} />
      </label>
    </div>
  );
}
