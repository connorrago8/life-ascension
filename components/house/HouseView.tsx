'use client';

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ROOMS, canPlace, finishOf, footprint, heartsFor, nextRot, roomBoostHint, roomName, shopStatus,
  type CatalogItem, type HouseState, type Kind, type PlacedItem, type RoomId, type Rot,
} from '../../lib/house/house';
import { FLOOR, ItemArt, LIGHT, WALLPAPER } from './art';
import type { useHouse } from './useHouse';

type Actions = Pick<ReturnType<typeof useHouse>, 'buy' | 'place' | 'store' | 'setFinish' | 'heart'>;
type Def = Pick<CatalogItem, 'key' | 'name' | 'w' | 'h' | 'layer' | 'kind'>;

function RoomBox({ house, room, defs, compact, selected, onCell, onItemDown }: {
  house: HouseState; room: RoomId; defs: ReadonlyMap<string, Def>; compact?: boolean; selected?: string | null;
  onCell?: (x: number, y: number) => void; onItemDown?: (item: PlacedItem, e: ReactPointerEvent) => void;
}) {
  const { cols, rows } = house.grid;
  const f = finishOf(house, room);
  const placed = house.items.filter((i) => i.room === room && i.x != null && i.y != null);
  const order = { rug: 0, wall: 1, floor: 2 } as const;
  placed.sort((a, b) => order[defs.get(a.key)?.layer ?? 'floor'] - order[defs.get(b.key)?.layer ?? 'floor']);
  const wallPct = 100 / rows;
  return (
    <div className={'ih-room' + (compact ? ' ih-room-compact' : '')} data-room={room}
      style={{ ['--ih-cols' as string]: cols, ['--ih-rows' as string]: rows }}>
      <div className="ih-wall" style={{ height: wallPct + '%', background: WALLPAPER[f.wallpaper ?? 'default'] ?? WALLPAPER.default }} />
      <div className="ih-floor" style={{ top: wallPct + '%', background: FLOOR[f.floor ?? 'default'] ?? FLOOR.default }} />
      {f.light && <div className="ih-light" style={{ background: LIGHT[f.light] }} />}
      {onCell && (
        <div className="ih-cells" data-testid="house-grid">
          {Array.from({ length: cols * rows }, (_, n) => {
            const x = n % cols, y = Math.floor(n / cols);
            return <button key={n} type="button" className={'ih-cell' + (y === 0 ? ' ih-cell-wall' : '')} data-x={x} data-y={y}
              aria-label={roomName(room) + ' ' + (y === 0 ? 'wall' : 'floor') + ' spot ' + (x + 1) + ', ' + y} onClick={() => onCell(x, y)} />;
          })}
        </div>
      )}
      {placed.map((item) => {
        const def = defs.get(item.key);
        if (!def) return null;
        const fp = footprint(def, item.rot);
        const turned = item.rot === 90 || item.rot === 270;
        const boxW = (fp.w / cols) * 100, boxH = (fp.h / rows) * 100;
        return (
          <div key={item.id} className={'ih-item ih-layer-' + def.layer + (selected === item.id ? ' is-selected' : '')}
            data-testid="house-item" data-item={item.key} data-id={item.id} data-x={item.x} data-y={item.y} data-rot={item.rot}
            style={{ left: ((item.x ?? 0) / cols) * 100 + '%', top: ((item.y ?? 0) / rows) * 100 + '%', width: boxW + '%', height: boxH + '%' }}
            onPointerDown={onItemDown ? (e) => onItemDown(item, e) : undefined}
            role={onItemDown ? 'button' : undefined} aria-label={onItemDown ? def.name : undefined} tabIndex={onItemDown ? 0 : undefined}>
            <ItemArt itemKey={item.key} w={def.w} h={def.layer === 'wall' ? 1 : def.h}
              style={turned && def.layer !== 'wall'
                ? { width: (fp.h / fp.w) * 100 + '%', height: (fp.w / fp.h) * 100 + '%', transform: 'translate(-50%, -50%) rotate(' + item.rot + 'deg)', position: 'absolute', left: '50%', top: '50%' }
                : { width: '100%', height: '100%', transform: item.rot === 180 && def.layer !== 'wall' ? 'rotate(180deg)' : undefined }} />
          </div>
        );
      })}
    </div>
  );
}

function Dollhouse({ house, defs, onOpen, onHeart, busy }: {
  house: HouseState; defs: ReadonlyMap<string, Def>; onOpen: (r: RoomId) => void; onHeart?: (r: RoomId) => void; busy: boolean;
}) {
  return (
    <section className="ih-dollhouse" aria-label="Izzy's house" data-testid="house-dollhouse">
      <div className="ih-sky" aria-hidden="true"><span /><span /><span /><span /></div>
      <div className="ih-roof" aria-hidden="true"><span className="ih-chimney" /><span className="ih-window-round" /></div>
      <div className="ih-floors">
        {ROOMS.map((r) => {
          const h = heartsFor(r.id, house.hearts, house.today);
          const count = house.items.filter((i) => i.room === r.id).length;
          return (
            <div key={r.id} className="ih-slot">
              <button type="button" className="ih-slot-open" onClick={() => onOpen(r.id)} aria-label={'Open ' + r.name} data-testid={'house-open-' + r.id}>
                <RoomBox house={house} room={r.id} defs={defs} compact />
                <span className="ih-slot-label">{r.name}{count === 0 ? ' · empty' : ''}</span>
              </button>
              {h.count > 0 && <span className="ih-heart-badge" data-testid={'house-hearts-' + r.id} aria-label={h.count + ' hearts'}>♥ {h.count}</span>}
              {onHeart && (
                <button type="button" className={'ih-heart-btn' + (h.mineToday ? ' is-on' : '')} disabled={busy || h.mineToday}
                  onClick={() => onHeart(r.id)} data-testid={'house-heart-' + r.id} aria-label={'Heart the ' + r.name}>{h.mineToday ? '♥' : '♡'}</button>
              )}
            </div>
          );
        })}
      </div>
      <div className="ih-ground" aria-hidden="true" />
    </section>
  );
}

const KIND_TABS: { id: Kind | 'all'; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'furniture', label: 'Furniture' }, { id: 'decor', label: 'Decor' },
  { id: 'wallpaper', label: 'Walls' }, { id: 'floor', label: 'Floors' }, { id: 'light', label: 'Lights' },
];

function Shop({ house, onBuy, busy }: { house: HouseState; onBuy: (item: CatalogItem) => void; busy: boolean }) {
  const [tab, setTab] = useState<Kind | 'all'>('all');
  const list = house.catalog.filter((c) => tab === 'all' || c.kind === tab);
  const sets = [...new Set(list.map((c) => c.setName))];
  return (
    <section className="ih-card" aria-labelledby="ih-shop-title" data-testid="house-shop">
      <header className="ih-card-head"><h2 id="ih-shop-title">Furniture shop</h2><span className="ih-chip">Fixed prices</span></header>
      <div className="ih-tabs" role="tablist">
        {KIND_TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>
      {sets.map((setName) => {
        const rows = list.filter((c) => c.setName === setName);
        return (
          <div key={setName} className="ih-set">
            <h3>{setName}</h3>
            <ul className="ih-shop-grid">
              {rows.map((c) => {
                const st = shopStatus(c, house);
                const hint = st === 'locked' ? roomBoostHint(c, house) : null;
                return (
                  <li key={c.key} className={'ih-shop-item is-' + st} data-testid={'shop-' + c.key} data-status={st}>
                    <div className="ih-shop-art">
                      {c.kind === 'wallpaper' ? <span className="ih-swatch" style={{ background: WALLPAPER[c.key] }} />
                        : c.kind === 'floor' ? <span className="ih-swatch" style={{ background: FLOOR[c.key] }} />
                        : c.kind === 'light' ? <span className="ih-swatch ih-swatch-light" style={{ background: (LIGHT[c.key] ?? '') + ', #2e2742' }} />
                        : <ItemArt itemKey={c.key} w={c.w} h={c.layer === 'wall' ? 1 : c.h} />}
                    </div>
                    <strong>{c.name}</strong>
                    <small>{c.room ? roomName(c.room) : 'Any room'}</small>
                    {st === 'owned' ? <span className="ih-owned">Owned</span>
                      : st === 'locked' ? <span className="ih-locked">Lv {c.unlockLevel}{hint ? ' · ' + hint + ' ' + (c.room ? roomName(c.room).toLowerCase() : '') + ' chore' + (hint === 1 ? '' : 's') + ' to unlock sooner' : ''}</span>
                      : <button type="button" className="ih-buy" disabled={busy || st === 'short'} onClick={() => onBuy(c)} data-testid={'buy-' + c.key}>
                          ✦ {c.price}
                        </button>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

function RoomEditor({ house, room, defs, actions, busy, onBack, onNotice }: {
  house: HouseState; room: RoomId; defs: ReadonlyMap<string, Def>; actions: Actions; busy: boolean; onBack: () => void; onNotice: (m: string) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; startX: number; startY: number; moved: boolean } | null>(null);
  const stored = house.items.filter((i) => i.room == null);
  const sel = house.items.find((i) => i.id === selected) ?? null;
  const selDef = sel ? defs.get(sel.key) : undefined;
  const f = finishOf(house, room);
  const editable = house.viewer === 'owner';

  async function tryPlace(item: PlacedItem, x: number, y: number, rot: Rot) {
    const check = canPlace(house, defs, item.id, item.key, room, x, y, rot);
    if (!check.ok) { onNotice(check.reason); return; }
    if (await actions.place(item.id, room, x, y, rot)) { setMoving(false); setSelected(item.id); }
  }
  function onCell(x: number, y: number) {
    if (!editable || !sel) return;
    if (sel.room !== room || moving) void tryPlace(sel, x, y, sel.rot);
  }
  function cellFromPoint(clientX: number, clientY: number) {
    const box = gridRef.current?.getBoundingClientRect();
    if (!box) return null;
    const x = Math.floor(((clientX - box.left) / box.width) * house.grid.cols);
    const y = Math.floor(((clientY - box.top) / box.height) * house.grid.rows);
    if (x < 0 || y < 0 || x >= house.grid.cols || y >= house.grid.rows) return null;
    return { x, y };
  }
  function onItemDown(item: PlacedItem, e: ReactPointerEvent) {
    if (!editable) return;
    e.preventDefault();
    setSelected(item.id); setMoving(false);
    drag.current = { id: item.id, startX: e.clientX, startY: e.clientY, moved: false };
    const el = e.currentTarget as HTMLElement;
    const move = (ev: PointerEvent) => {
      const d = drag.current; if (!d) return;
      const dx = ev.clientX - d.startX, dy = ev.clientY - d.startY;
      if (Math.abs(dx) + Math.abs(dy) > 8) d.moved = true;
      if (d.moved) el.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      el.style.transform = '';
      const d = drag.current; drag.current = null;
      if (!d || !d.moved) return;
      const def = defs.get(item.key);
      const fp = def ? footprint(def, item.rot) : { w: 1, h: 1 };
      const box = gridRef.current?.getBoundingClientRect();
      const cellW = box ? box.width / house.grid.cols : 0, cellH = box ? box.height / house.grid.rows : 0;
      const c = cellFromPoint(ev.clientX - ((fp.w - 1) * cellW) / 2, ev.clientY - ((fp.h - 1) * cellH) / 2);
      if (c) void tryPlace(item, c.x, c.y, item.rot);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }
  const ownedFinishes = (kind: 'wallpaper' | 'floor' | 'light') => house.catalog.filter((c) => c.kind === kind && house.finishes.includes(c.key));

  return (
    <section className="ih-editor" aria-label={roomName(room)} data-testid="house-editor" data-room={room}>
      <header className="ih-editor-head">
        <button type="button" className="ih-back" onClick={onBack} data-testid="house-back">‹ House</button>
        <h2>{roomName(room)}</h2>
        <span />
      </header>
      <div className="ih-editor-stage" ref={gridRef}>
        <RoomBox house={house} room={room} defs={defs} selected={selected} onCell={editable ? onCell : undefined} onItemDown={editable ? onItemDown : undefined} />
      </div>
      {editable && sel && sel.room === room && selDef && (
        <div className="ih-toolbar" data-testid="house-toolbar">
          <strong>{selDef.name}</strong>
          <button type="button" disabled={busy} data-testid="house-rotate" onClick={() => void tryPlace(sel, sel.x ?? 0, sel.y ?? 1, nextRot(sel.rot))}>↻ Rotate</button>
          <button type="button" disabled={busy} data-testid="house-move" aria-pressed={moving} onClick={() => setMoving((m) => !m)}>{moving ? 'Tap a spot…' : '✥ Move'}</button>
          <button type="button" disabled={busy} data-testid="house-store" onClick={() => { void actions.store(sel.id); setSelected(null); }}>⌂ Store</button>
        </div>
      )}
      {editable && sel && sel.room == null && <p className="ih-hint" role="status">Tap a spot in the room to place {selDef?.name ?? 'it'}. Wall pieces go on the top row.</p>}
      {editable && !sel && <p className="ih-hint">Pick something from storage, then tap a spot. Drag pieces to move them.</p>}
      {editable && (
        <section className="ih-card" aria-label="Storage" data-testid="house-storage">
          <header className="ih-card-head"><h3>Storage</h3><span className="ih-chip">{stored.length}</span></header>
          {stored.length === 0 ? <p className="ih-muted">Nothing in storage. Buy something in the shop below.</p> : (
            <ul className="ih-tray">
              {stored.map((i) => {
                const d = defs.get(i.key);
                return (
                  <li key={i.id}>
                    <button type="button" className={selected === i.id ? 'is-selected' : ''} onClick={() => { setSelected(i.id); setMoving(false); }} data-testid={'storage-' + i.key}>
                      <ItemArt itemKey={i.key} w={d?.w ?? 1} h={d?.layer === 'wall' ? 1 : d?.h ?? 1} />
                      <span>{d?.name ?? i.key}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
      {editable && (
        <section className="ih-card" aria-label="Walls, floor and light">
          <header className="ih-card-head"><h3>Walls, floor and light</h3></header>
          {(['wallpaper', 'floor', 'light'] as const).map((kind) => (
            <div key={kind} className="ih-finish-row">
              <span>{kind === 'wallpaper' ? 'Walls' : kind === 'floor' ? 'Floor' : 'Light'}</span>
              <div className="ih-swatches">
                <button type="button" aria-pressed={!f[kind]} onClick={() => void actions.setFinish(room, kind, null)} className="ih-swatch-btn">Plain</button>
                {ownedFinishes(kind).map((c) => (
                  <button key={c.key} type="button" aria-pressed={f[kind] === c.key} className="ih-swatch-btn" data-testid={'finish-' + c.key}
                    onClick={() => void actions.setFinish(room, kind, c.key)}>
                    <span className="ih-swatch" style={{ background: kind === 'wallpaper' ? WALLPAPER[c.key] : kind === 'floor' ? FLOOR[c.key] : (LIGHT[c.key] ?? '') + ', #2e2742' }} />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="ih-fine">Buy walls, floors and lights in the shop once, then use them in any room.</p>
        </section>
      )}
    </section>
  );
}

export function HouseView({ house, actions, busy, notice, onNotice }: {
  house: HouseState; actions: Actions; busy: boolean; notice: string; onNotice: (m: string) => void;
}) {
  const [room, setRoom] = useState<RoomId | null>(null);
  const defs = useMemo(() => new Map<string, Def>(house.catalog.map((c) => [c.key, c])), [house.catalog]);
  const owner = house.viewer === 'owner';
  const placedCount = house.items.filter((i) => i.room).length;
  return (
    <>
      <header className="ih-hero">
        <div>
          <p className="ih-eyebrow">{owner ? 'Your home' : 'Visiting'}</p>
          <h1>Izzy's House</h1>
          <p className="ih-sub">{owner
            ? (placedCount === 0 ? 'It starts empty. Finish chores, earn home tokens, and make it yours.' : placedCount + ' pieces placed. Keep decorating!')
            : 'Read-only visit. Leave a heart on a room you love.'}</p>
        </div>
        {owner && <div className="ih-tokens" data-testid="house-tokens" aria-label={(house.tokens ?? 0) + ' home tokens'}><strong>✦ {house.tokens ?? 0}</strong><small>home tokens</small></div>}
      </header>
      {notice && <p className="ih-toast" role="status" data-testid="house-notice">{notice}</p>}
      {room ? (
        <RoomEditor house={house} room={room} defs={defs} actions={actions} busy={busy} onBack={() => setRoom(null)} onNotice={onNotice} />
      ) : (
        <>
          <Dollhouse house={house} defs={defs} onOpen={setRoom} onHeart={owner ? undefined : (r) => void actions.heart(r)} busy={busy} />
          {owner && (
            <section className="ih-card ih-earn" aria-label="How to earn">
              <p>✦ {house.earn.chore} per chore you finish · ✦ {house.earn.roomClear} when a room is cleared · ✦ {house.earn.boardClear} when the whole board is cleared.</p>
              <p className="ih-fine">Room chores unlock that room's pieces sooner. New sets open as you level up. <a href="/chores">Open the chore board</a></p>
            </section>
          )}
          {owner && <Shop house={house} busy={busy} onBuy={(c) => void actions.buy(c.key, c.name)} />}
          {owner && house.recent.length > 0 && (
            <section className="ih-card" aria-label="Recent tokens">
              <header className="ih-card-head"><h3>Recent</h3></header>
              <ul className="ih-recent">{house.recent.map((r, n) => <li key={n}><span>{r.label}</span><b className={r.amount > 0 ? 'up' : 'down'}>{r.amount > 0 ? '+' : '−'}{Math.abs(r.amount)}</b></li>)}</ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
