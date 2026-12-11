'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { defaultWardrobeCategory, type CategoryTab, type WardrobeCategoryId } from '../../lib/wardrobeCategories';

/** Sticky, sideways-scrolling chip row. Each chip shows unlocked/total for its category. */
export function WardrobeCategoryTabs({
  tabs,
  active,
  onSelect,
  panelId,
}: {
  tabs: readonly CategoryTab[];
  active: WardrobeCategoryId | null;
  onSelect: (id: WardrobeCategoryId) => void;
  panelId: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const baseId = useId();
  useEffect(() => {
    const chip = list.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    chip?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);
  if (tabs.length === 0) return null;
  return (
    <div className="wardrobe-cats" ref={list} role="tablist" aria-label="Unlock categories">
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            id={`${baseId}-${tab.id}`}
            type="button"
            role="tab"
            className="wardrobe-cat"
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
              event.preventDefault();
              const index = tabs.findIndex((row) => row.id === tab.id);
              const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
              onSelect(next.id);
              list.current?.querySelector<HTMLElement>(`#${CSS.escape(`${baseId}-${next.id}`)}`)?.focus();
            }}
          >
            <span>{tab.label}</span>
            <span className="wardrobe-cat-count" aria-label={`${tab.unlocked} of ${tab.total} unlocked`}>{tab.unlocked}/{tab.total}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Keeps the chosen tab; falls back to the sensible default when it has no items. */
export function useWardrobeCategory(tabs: readonly CategoryTab[]) {
  const [chosen, setChosen] = useState<WardrobeCategoryId | null>(null);
  const active = chosen && tabs.some((tab) => tab.id === chosen) ? chosen : defaultWardrobeCategory(tabs);
  return [active, setChosen] as const;
}
