'use client';

import { useEffect, useState } from 'react';
import { WEAR_SLOT_LABEL, WEAR_SLOT_BY_ID, piecesReplaced } from '../../lib/cosmeticLayers';
import { rarityForLevel, type Rarity } from '../../lib/cosmeticRarity';
import { filterItems, stateCopy } from '../../lib/wardrobeView';
import { RarityBadge } from '../wardrobe/RarityBadge';
import { WardrobeFilters } from '../wardrobe/WardrobeFilters';
import { WardrobeCategoryTabs, useWardrobeCategory } from '../wardrobe/WardrobeCategoryTabs';
import { wardrobeCategoryOf, wardrobeCategoryTabs } from '../../lib/wardrobeCategories';
import { nextLevelTier, PASS_TIERS } from '../../lib/companionPass';
import { levelProgress } from '../../lib/level';
import { cosmeticTitle } from '../../lib/levelTitles';
import { nextEvenUnlock } from '../../lib/levelUpCopy';
import { supabase } from '../../lib/supabase';
import { CompanionHero } from './CompanionHero';

export type WardrobeItem = {
  id: string;
  label: string;
  slot: string;
  unlockLevel: number;
  owned: boolean;
  worn: boolean;
  fresh: boolean;
  grantKind?: string;
  activityKey?: string | null;
  activityNeed?: number | null;
  description?: string | null;
  wearSlot?: string;
  wearSlotLabel?: string;
  layerRole?: string;
  conflicts?: string[];
  replaces?: string | null;
  rarity?: Rarity;
  unlockedAt?: string | null;
};

export type Wardrobe = {
  level: number;
  xp: number;
  xpForNext: number;
  items: WardrobeItem[];
  favoriteId?: string | null;
};

export function useCompanionWardrobe() {
  const [wardrobe, setWardrobe] = useState<Wardrobe | null>(null);
  const [banner, setBanner] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data, error } = await supabase().rpc('companion_wardrobe');
    if (error) {
      setNote(error.message);
      return;
    }
    const next = data as Wardrobe;
    setWardrobe(next);
    const fresh = (next.items ?? []).filter((item) => item.fresh).map((item) => item.label);
    if (fresh.length > 0) setBanner(fresh);
  }

  async function markSeen() {
    await supabase().rpc('companion_mark_cosmetics_seen');
  }

  useEffect(() => { void load(); }, []);

  async function wear(id: string, on: boolean) {
    setBusy(true);
    setNote('');
    const { data, error } = await supabase().rpc('companion_wear_cosmetic', { p_id: id, p_wear: on });
    setBusy(false);
    if (error) {
      setNote("Outfit didn't save. Your previous gear is still on.");
      return;
    }
    const next = data as Wardrobe;
    const label = next.items?.find((item) => item.id === id)?.label ?? 'Gear';
    setNote(on ? `${label} equipped` : '');
    setWardrobe(next);
  }

  return { wardrobe, banner, note, busy, wear, reload: load, markSeen };
}

export function CompanionPassView({
  wardrobe,
  banner,
  note,
  busy,
  onWear,
}: {
  wardrobe: Wardrobe | null;
  banner: string[];
  note?: string;
  busy?: boolean;
  onWear?: (id: string, on: boolean) => void;
}) {
  const [zoom, setZoom] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [filters, setFilters] = useState<{ state: 'all' | 'worn' | 'new' | 'unlocked' | 'locked'; wearSlot: string; query: string }>({ state: 'all', wearSlot: '', query: '' });
  // Seasonal event pieces without finished art stay off the grid until earned; the event card shows the goal.
  const items = (wardrobe?.items ?? []).filter((item) => item.owned || !item.id.startsWith('evt-'));
  const worn = items.filter((item) => item.worn).map((item) => item.id);
  const fraction = wardrobe ? levelProgress(wardrobe.xp) : 0;
  const ordered = [...items].sort((a, b) => a.unlockLevel - b.unlockLevel || a.label.localeCompare(b.label));
  const ownedGear = items.filter((item) => item.grantKind !== 'activity' && item.owned);
  const shown = previewId && !worn.includes(previewId) ? [...worn, previewId] : worn;
  const equipped = items.filter((item) => item.worn);
  const nextLevel = wardrobe ? nextEvenUnlock(wardrobe.level) : null;
  // Categorized unlocks: one tab per category, unlocked/total on each chip.
  const categorized = ordered.map((item) => ({ ...item, wearSlot: item.wearSlot ?? WEAR_SLOT_BY_ID.companion[item.id]?.wearSlot }));
  const tabs = wardrobeCategoryTabs(categorized);
  const [activeCategory, setActiveCategory] = useWardrobeCategory(tabs);
  const categoryItems = categorized.filter((item) => wardrobeCategoryOf(item) === activeCategory);
  const categoryLabel = tabs.find((tab) => tab.id === activeCategory)?.label ?? 'Unlocks';

  return (
    <section className="companion-card cq-pass" aria-label="Wardrobe">
      <button
        className={zoom ? 'cq-stage is-zoomed' : 'cq-stage'}
        type="button"
        aria-pressed={zoom}
        onClick={() => setZoom((value) => !value)}
      >
        <CompanionHero worn={shown} />
      </button>
      {wardrobe && (
        <div className="cq-level">
          <p>Level {wardrobe.level}</p>
          <p className="cq-title-line">{cosmeticTitle(wardrobe.level, 'izzy')}</p>
          <div className="cq-xpbar" aria-label={`${wardrobe.xp} XP toward the next level`}>
            <span style={{ width: `${Math.round(fraction * 100)}%` }} />
          </div>
          <p className="muted">{wardrobe.xp} XP · {wardrobe.xpForNext} to the next level</p>
        </div>
      )}
      <HideToggles />
      {equipped.length > 0 && (
        <p>Wearing {equipped.map((item) => item.label).join(', ')}.</p>
      )}
      {nextLevel != null && <p className="cq-next">Your next unlock is at Level {nextLevel}.</p>}
      {banner.length > 0 && (
        <p className="companion-fanfare" role="status">
          New gear unlocked: {banner.join(', ')}.
        </p>
      )}
      <h2 className="cq-section">Currently worn</h2>
      <ul className="cq-list">
        {equipped.map((item) => (
          <li key={item.id}>
            <span className="muted">{item.wearSlotLabel ?? WEAR_SLOT_LABEL[item.wearSlot ?? ''] ?? item.slot}: {item.label}</span>
            <button className="btn ghost" type="button" disabled={busy} onClick={() => onWear?.(item.id, false)}>Take off</button>
          </li>
        ))}
      </ul>
      <WardrobeCategoryTabs tabs={tabs} active={activeCategory} onSelect={setActiveCategory} panelId="izzy-unlock-panel" />
      <WardrobeFilters
        state={filters.state}
        wearSlot={filters.wearSlot}
        query={filters.query}
        slots={[]}
        onChange={setFilters}
      />
      <h2 className="cq-section">{categoryLabel}</h2>
      <ol className="cq-track" id="izzy-unlock-panel" role="tabpanel" aria-label={categoryLabel}>
        {filterItems(categoryItems, filters).map((item) => (
          <Tier
            key={item.id}
            item={item}
            items={items}
            busy={busy}
            previewing={previewId === item.id}
            onWear={onWear}
            onPreview={(id) => setPreviewId((current) => current === id ? null : id)}
          />
        ))}
        {filterItems(categoryItems, filters).length === 0 && <li className="muted">No pieces match this filter.</li>}
      </ol>
      {ownedGear.length === 0 && <p className="empty-state">Your first piece of gear unlocks at Level 2.</p>}
      {items.length === 0 && <p className="muted">{PASS_TIERS.length} cosmetic tiers. Clothes never change quests or combat.</p>}
      {note && <p className="message" role="status">{note}</p>}
    </section>
  );
}

export function CompanionWardrobe() {
  const state = useCompanionWardrobe();
  return (
    <CompanionPassView
      wardrobe={state.wardrobe}
      banner={state.banner}
      note={state.note}
      busy={state.busy}
      onWear={(id, on) => void state.wear(id, on)}
    />
  );
}

function HideToggles() {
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

function replaceLine(item: WardrobeItem, items: readonly WardrobeItem[]): string {
  if (item.worn) return '';
  const wornIds = items.filter((row) => row.worn).map((row) => row.id);
  const ids = item.conflicts?.length ? item.conflicts : piecesReplaced(item.id, wornIds, 'companion');
  const labels = ids.map((id) => items.find((row) => row.id === id)?.label ?? id);
  return labels.length > 0 ? `Replaces ${labels.join(', ')}` : '';
}

function Tier({
  item,
  items,
  busy,
  previewing,
  onWear,
  onPreview,
}: {
  item: WardrobeItem;
  items: readonly WardrobeItem[];
  busy?: boolean;
  previewing?: boolean;
  onWear?: (id: string, on: boolean) => void;
  onPreview?: (id: string) => void;
}) {
  const replaces = replaceLine(item, items);
  const slotLabel = item.wearSlotLabel ?? WEAR_SLOT_LABEL[item.wearSlot ?? ''] ?? item.slot;
  return (
    <li className={item.owned ? 'cq-tier is-owned' : 'cq-tier is-locked'}>
      <span className="cq-tier-level">{item.grantKind === 'activity' ? '★' : item.unlockLevel}</span>
      <span>
        <strong>{item.label}</strong>
        <RarityBadge rarity={item.rarity ?? rarityForLevel(item.unlockLevel, item.grantKind === 'activity' ? 'activity' : 'level')} />
        <small>
          {stateCopy(item.worn ? 'worn' : item.owned && item.fresh ? 'new' : item.owned ? 'unlocked' : 'locked', item.unlockLevel)}
          {' · '}
          {slotLabel}
          {item.description
            ? ` · ${item.description}`
            : item.grantKind === 'activity'
            ? ` · Log ${item.activityKey} ${item.activityNeed} times`
            : ` · Level ${item.unlockLevel}`}
        </small>
        {replaces && <small>{replaces}</small>}
        {item.id.startsWith('evt-') && <small>Art coming soon</small>}
      </span>
      {item.owned ? (
        <button className="btn ghost" type="button" aria-pressed={item.worn} disabled={busy} onClick={() => onWear?.(item.id, !item.worn)}>
          {item.worn ? 'Take off' : 'Wear'}
        </button>
      ) : (
        <button className="btn ghost" type="button" aria-pressed={previewing} onClick={() => onPreview?.(item.id)}>
          {previewing ? 'Close preview' : 'Preview'}
        </button>
      )}
    </li>
  );
}

export function nextTierLabel(items: readonly WardrobeItem[]): string | null {
  const next = nextLevelTier(items);
  if (!next) return null;
  return items.find((item) => item.id === next.id)?.label ?? null;
}
