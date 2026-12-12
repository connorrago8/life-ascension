'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ROOMS, canPlace, finishOf, footprint, heartsFor, nextRot, roomBoostHint, roomName, shopStatus,
  type CatalogItem, type HouseState, type Kind, type PlacedItem, type RoomId, type Rot,
} from '../../lib/house/house';
import { FLOOR, GLOWS, ItemArt, LIGHT, WALLPAPER } from './art';
import { Facade, Garden, Roof, Sparkle, SkyDecor, WindowArt, chicagoHour, todForHour, type Tod } from './scenery';
import type { useHouse } from './useHouse';

type Actions = Pick<ReturnType<typeof useHouse>, 'buy' | 'place' | 'store' | 'setFinish' | 'heart'>;
type Def = Pick<CatalogItem, 'key' | 'name' | 'w' | 'h' | 'layer' | 'kind'>;

const WINDOW_PREF: Record<RoomId, number> = { bedroom: 4, bathroom: 1, living: 1, kitchen: 4, laundry: 4, entry: 4 };

/** First free wall column for this room's window, starting at its favourite spot. Pieces on the wall always win. */
function windowCol(house: HouseState, room: RoomId, defs: ReadonlyMap<string, Def>): number | null {
  const taken = new Set<number>();
  for (const i of house.items) {
    const d = defs.get(i.key);
    if (i.room !== room || !d || d.layer !== 'wall' || i.x == null) continue;
    const w = footprint(d, i.rot).w;
    for (let c = i.x; c < i.x + w; c += 1) taken.add(c);
  }
  const order = [WINDOW_PREF[room], 1, 2, 3, 4, 0, 5];
  return order.find((c) => c >= 0 && c < house.grid.cols && !taken.has(c)) ?? null;
}

function RoomBox({ house, room, defs, compact, selected, sparkle, onCell, onItemDown }: {
  house: HouseState; room: RoomId; defs: ReadonlyMap<string, Def>; compact?: boolean; selected?: string | null;
  sparkle?: { x: number; y: number; stamp: number } | null;
  onCell?: (x: number, y: number) => void; onItemDown?: (item: PlacedItem, e: ReactPointerEvent) => void;
}) {
  const { cols, rows } = house.grid;
  const f = finishOf(house, room);
  const placed = house.items.filter((i) => i.room === room && i.x != null && i.y != null);
  const order = { rug: 0, wall: 1, floor: 2 } as const;
  placed.sort((a, b) => order[defs.get(a.key)?.layer ?? 'floor'] - order[defs.get(b.key)?.layer ?? 'floor'] || (a.y ?? 0) - (b.y ?? 0));
  const wallPct = 100 / rows;
  const wc = windowCol(house, room, defs);
  return (
    <div className={'ih-room' + (compact ? ' ih-room-compact' : '')} data-room={room}
      style={{ ['--ih-cols' as string]: cols, ['--ih-rows' as string]: rows }}>
      <div className="ih-wall" style={{ height: wallPct + '%', background: WALLPAPER[f.wallpaper ?? 'default'] ?? WALLPAPER.default }} />
      <div className="ih-floor" style={{ top: wallPct + '%', background: FLOOR[f.floor ?? 'default'] ?? FLOOR.default }} />
      <div className="ih-baseboard" style={{ top: 'calc(' + wallPct + '% - 3px)' }} />
      {wc != null && (
        <>
          <div className="ih-window" aria-hidden="true" data-testid="house-window" style={{ left: (wc / cols) * 100 + '%', width: 100 / cols + '%', height: wallPct + '%' }}><WindowArt /></div>
          <div className="ih-beam" aria-hidden="true" style={{ left: ((wc - 0.2) / cols) * 100 + '%', top: wallPct + '%', width: (100 / cols) * 1.6 + '%', height: (100 - wallPct) * 0.7 + '%' }} />
        </>
      )}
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
        const boxW = (fp.w / cols) * 100, boxH = (fp.h / rows) * 100;
        return (
          <div key={item.id} className={'ih-item ih-layer-' + def.layer + (selected === item.id ? ' is-selected' : '')}
            data-testid="house-item" data-item={item.key} data-id={item.id} data-x={item.x} data-y={item.y} data-rot={item.rot}
            style={{ left: ((item.x ?? 0) / cols) * 100 + '%', top: ((item.y ?? 0) / rows) * 100 + '%', width: boxW + '%', height: boxH + '%' }}
            onPointerDown={onItemDown ? (e) => onItemDown(item, e) : undefined}
            role={onItemDown ? 'button' : undefined} aria-label={onItemDown ? def.name : undefined} tabIndex={onItemDown ? 0 : undefined}>
            <ItemArt itemKey={item.key} w={fp.w} h={fp.h} flip={item.rot === 180 || item.rot === 270} style={{ width: '100%', height: '100%' }} />
          </div>
        );
      })}
      {placed.map((item) => {
        const g = GLOWS[item.key];
        const def = defs.get(item.key);
        if (!g || !def) return null;
        const fp = footprint(def, item.rot);
        const cx = (((item.x ?? 0) + fp.w / 2) / cols) * 100, cy = (((item.y ?? 0) + fp.h * (0.5 - g.dy / 2)) / rows) * 100;
        return <span key={'g' + item.id} className="ih-glow" aria-hidden="true"
          style={{ left: cx + '%', top: cy + '%', width: (g.r * 2 / cols) * 100 + '%', background: 'radial-gradient(circle, ' + g.c + ', transparent 68%)' }} />;
      })}
      {sparkle && <Sparkle stamp={sparkle.stamp} cx={((sparkle.x + 0.5) / cols) * 100} cy={((sparkle.y + 0.5) / rows) * 100} />}
      <div className="ih-vignette" aria-hidden="true" />
    </div>
  );
}

function Dollhouse({ house, defs, onOpen, onHeart, busy }: {
  house: HouseState; defs: ReadonlyMap<string, Def>; onOpen: (r: RoomId) => void; onHeart?: (r: RoomId) => void; busy: boolean;
}) {
  const [tod, setTod] = useState<Tod>('day');
  useEffect(() => {
    const tick = () => setTod(todForHour(chicagoHour()));
    tick();
    const t = window.setInterval(tick, 5 * 60 * 1000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <section className="ih-dollhouse" aria-label="Izzy's house" data-testid="house-dollhouse" data-tod={tod}>
      <SkyDecor tod={tod} />
      <Roof />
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
      <Facade />
      <Garden />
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
                    <small className="ih-room-tag">{c.room ? roomName(c.room) : 'Any room'}</small>
                    {st === 'owned' ? <span className="ih-owned">Owned</span>
                      : st === 'locked' ? <span className="ih-locked"><b>🔒 Level {c.unlockLevel}</b>{hint ? <em>{hint + ' ' + (c.room ? roomName(c.room).toLowerCase() : '') + ' chore' + (hint === 1 ? '' : 's') + ' to unlock sooner'}</em> : null}</span>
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
  const [sparkle, setSparkle] = useState<{ x: number; y: number; stamp: number } | null>(null);
  useEffect(() => {
    if (!sparkle) return;
    const t = window.setTimeout(() => setSparkle(null), 1500);
    return () => window.clearTimeout(t);
  }, [sparkle]);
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
    if (await actions.place(item.id, room, x, y, rot)) { setMoving(false); setSelected(item.id); setSparkle({ x, y, stamp: Date.now() }); }
  }
  function onCell(x: number, y: number) {
    if (!editable || !sel) return;
    if (sel.room !== room || moving) void tryPlace(sel, x, y, sel.rot);
  }
  function cellFromPoint(clientX: number, clientY: number) {
    const box = (gridRef.current?.querySelector('.ih-room') as HTMLElement | null)?.getBoundingClientRect();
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
      const box = (gridRef.current?.querySelector('.ih-room') as HTMLElement | null)?.getBoundingClientRect();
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
        <RoomBox house={house} room={room} defs={defs} selected={selected} sparkle={sparkle} onCell={editable ? onCell : undefined} onItemDown={editable ? onItemDown : undefined} />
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
