'use client';

import { useEffect, useState } from 'react';
import { ADVENTURER_COSMETICS, type AdventurerCosmetic } from '../lib/adventurerCosmetics';
import { WEAR_SLOT_BY_ID, WEAR_SLOT_LABEL, piecesReplaced } from '../lib/cosmeticLayers';
import { RarityBadge } from './wardrobe/RarityBadge';
import { WardrobeFilters } from './wardrobe/WardrobeFilters';
import { WardrobeCategoryTabs, useWardrobeCategory } from './wardrobe/WardrobeCategoryTabs';
import { wardrobeCategoryOf, wardrobeCategoryTabs } from '../lib/wardrobeCategories';
import { filterItems, stateCopy } from '../lib/wardrobeView';
import { supabase } from '../lib/supabase';
import { CosmeticLevelUp } from './CosmeticLevelUp';

const EMPTY_WORN: readonly string[] = [];

type Props = {
  level: number;
  wornIds?: readonly string[];
  onWornChange?: (ids: readonly string[]) => void;
  /** Layout preview only. Wear is not sent to the server. */
  readOnly?: boolean;
  label?: string;
  /** Controlled wardrobe panel. When set, the parent owns the open/close button. */
  open?: boolean;
};

export function AdventurerCosmeticTrack({ level, wornIds = EMPTY_WORN, onWornChange, readOnly = false, label, open }: Props) {
  const [busy, setBusy] = useState(false);
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = typeof open === 'boolean';
  const wardrobeOpen = controlled ? open : ownOpen;
  const [error, setError] = useState('');
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const worn = new Set(wornIds);
  // Categorized unlocks.
  // Seasonal pieces are granted by events, not by level, and none has finished art yet, so they stay off the grid unless worn.
  const cosmeticRows = ADVENTURER_COSMETICS.filter((item) => item.grantKind !== 'event' || worn.has(item.id)).map((item) => ({
    ...item,
    wearSlot: WEAR_SLOT_BY_ID.adventurer[item.id]?.wearSlot,
    owned: item.unlockLevel <= level,
    worn: worn.has(item.id),
    fresh: false,
  }));
  const tabs = wardrobeCategoryTabs(cosmeticRows);
  const [activeCategory, setActiveCategory] = useWardrobeCategory(tabs);
  const categoryLabel = tabs.find((tab) => tab.id === activeCategory)?.label ?? 'Cosmetics';
  const [filters, setFilters] = useState<{ state: 'all' | 'worn' | 'new' | 'unlocked' | 'locked'; wearSlot: string; query: string }>({ state: 'all', wearSlot: '', query: '' });

  useEffect(() => {
    if (readOnly || typeof window === 'undefined') return;
    const key = 'la.cosmetic-level.connor';
    const stored = window.localStorage.getItem(key);
    const previous = stored == null ? null : Number(stored);
    if (previous == null || !Number.isFinite(previous)) {
      window.localStorage.setItem(key, String(level));
      return;
    }
    if (level > previous) {
      window.localStorage.setItem(key, String(level));
      setLevelUp(level);
    }
  }, [level, readOnly]);

  async function toggle(item: AdventurerCosmetic) {
    if (readOnly || item.unlockLevel > level || busy) return;
    const next = !worn.has(item.id);
    setBusy(true);
    setError('');
    const { error: rpcError } = await supabase().rpc('adventurer_set_worn', { p_id: item.id, p_wear: next });
    setBusy(false);
    if (rpcError) {
      setError("Outfit didn't save. Your previous gear is still on.");
      return;
    }
    const copy = new Set(wornIds);
    if (next) {
      for (const id of piecesReplaced(item.id, [...copy], 'adventurer')) copy.delete(id);
      copy.add(item.id);
      setError(`${item.label} equipped`);
    } else {
      copy.delete(item.id);
      setError('');
    }
    onWornChange?.([...copy]);
  }

  const unlocked = levelUp == null ? null : ADVENTURER_COSMETICS.find((item) => item.unlockLevel === levelUp) ?? null;
  return (
    <section className="adventurer-track" aria-label="Adventurer cosmetics">
      {levelUp != null && (
        <CosmeticLevelUp
          who="connor"
          level={levelUp}
          item={unlocked ? { id: unlocked.id, label: unlocked.label } : null}
          characterHref="/character"
          onClose={() => setLevelUp(null)}
        />
      )}
      {!controlled && (
        <button
          type="button"
          className="btn ghost"
          aria-expanded={wardrobeOpen}
          aria-controls="adventurer-wardrobe-rewards"
          onClick={() => setOwnOpen((current) => !current)}
        >
          {wardrobeOpen ? 'Close Wardrobe' : 'Wardrobe'}
        </button>
      )}
      {wardrobeOpen && (
        <div id="adventurer-wardrobe-rewards">
          <h2 className="cq-section">Currently worn</h2>
          <ul className="cq-list">
            {ADVENTURER_COSMETICS.filter((item) => worn.has(item.id)).map((item) => (
              <li key={item.id}>
                <span className="muted">{WEAR_SLOT_LABEL[WEAR_SLOT_BY_ID.adventurer[item.id]?.wearSlot ?? '']}: {item.label}</span>
                <button type="button" className="btn ghost" disabled={busy || readOnly} onClick={() => void toggle(item)}>Take off</button>
              </li>
            ))}
          </ul>
          <WardrobeToggles />
          <h2 className="cq-section">Cosmetics</h2>
          <p className="muted">Unlock a new piece every 2 levels. Cosmetics never change stats.</p>
          <WardrobeCategoryTabs tabs={tabs} active={activeCategory} onSelect={setActiveCategory} panelId="adventurer-unlock-panel" />
          <WardrobeFilters
            state={filters.state}
            wearSlot={filters.wearSlot}
            query={filters.query}
            slots={[]}
            onChange={setFilters}
          />
          <h3 className="cq-section">{categoryLabel}</h3>
          {readOnly && <p className="muted">Preview only. Nothing here is saved.</p>}
      <ul className="cq-track" id="adventurer-unlock-panel" role="tabpanel" aria-label={categoryLabel}>
        {filterItems(cosmeticRows.filter((item) => wardrobeCategoryOf(item) === activeCategory), filters).map((item) => {
          const owned = item.owned === true;
          const isWorn = item.worn === true;
          const full = ADVENTURER_COSMETICS.find((row) => row.id === item.id)!;
          return (
            <li key={item.id} className={owned ? 'cq-tier is-owned' : 'cq-tier is-locked'}>
              <span className="cq-tier-level">L{item.unlockLevel}</span>
              <div>
                <strong>{item.label}</strong>
                <RarityBadge rarity={full.rarity} />
                <span className="muted"> · {stateCopy(isWorn ? 'worn' : owned ? 'unlocked' : 'locked', item.unlockLevel)} · {WEAR_SLOT_LABEL[item.wearSlot ?? ''] ?? full.slot} · Level {item.unlockLevel}</span>
                {!isWorn && owned && <ReplaceNote id={item.id} worn={worn} />}
              </div>
              {owned ? (
                <button
                  type="button"
                  className="btn ghost"
                  disabled={busy || readOnly}
                  onClick={() => void toggle(full)}
                >
                  {isWorn ? 'Take off' : 'Wear'}
                </button>
              ) : (
                <span className="cq-lock">Locked</span>
              )}
            </li>
          );
        })}
      </ul>
        </div>
      )}
      {error && <p className="message" role="status">{error}</p>}
    </section>
  );
}

function ReplaceNote({ id, worn }: { id: string; worn: Set<string> }) {
  const labels = piecesReplaced(id, [...worn], 'adventurer')
    .map((other) => ADVENTURER_COSMETICS.find((item) => item.id === other)?.label ?? other);
  if (labels.length === 0) return null;
  return <span className="muted"> Replaces {labels.join(', ')}</span>;
}

function WardrobeToggles() {
  const [tattoo, setTattoo] = useState(true);
  const [aura, setAura] = useState(true);
  useEffect(() => {
    setTattoo(window.localStorage.getItem('la.wardrobe.hide.tattoo') !== '1');
    setAura(window.localStorage.getItem('la.wardrobe.hide.aura') !== '1');
  }, []);
  function save(key: string, show: boolean) {
    if (show) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, '1');
    window.dispatchEvent(new Event('la:wardrobe-hide'));
  }
  return (
    <div className="cq-hide">
      <label><input type="checkbox" checked={tattoo} onChange={(event) => { setTattoo(event.target.checked); save('la.wardrobe.hide.tattoo', event.target.checked); }} /> Show tattoos</label>
      <label><input type="checkbox" checked={aura} onChange={(event) => { setAura(event.target.checked); save('la.wardrobe.hide.aura', event.target.checked); }} /> Show aura</label>
    </div>
  );
}
