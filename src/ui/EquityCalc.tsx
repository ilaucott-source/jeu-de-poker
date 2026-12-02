import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { GRID_LABELS, gridName } from '../engine/ranges';
import { cardStr, classFill, classCombos, comboCards, comboKey, formatRange, parseRange, topRange } from '../engine/rangeText';
import type { RangeEquityInput, RangeEquityProgress } from '../engine/rangeEquity';
import type { RangeJob, RangeJobUpdate } from '../engine/rangeEquity.worker';

/* ---------- Équité main / range contre ranges, façon PokerStove (Hold'em) ---------- */

type Mode = 'range' | 'hand';
interface Player {
  mode: Mode;
  combos: Set<string>;
  cards: number[];
}
type Focus = { kind: 'player'; i: number } | { kind: 'board' } | { kind: 'dead' };

const COLORS = ['#f2c55c', '#5ec8e5', '#f07a7a', '#b394f5', '#7bd88f', '#f0a35e'];
const MAX_PLAYERS = 6;
const SUIT_SYMBOL = ['♣', '♦', '♥', '♠'];
const SUIT_ROWS = [3, 2, 1, 0]; // pique, cœur, carreau, trèfle
const rankLabel = (c: number) => (c >> 2 === 8 ? '10' : cardStr(c)[0]);
const red = (c: number) => (c & 3) === 1 || (c & 3) === 2;
const fmtPct = (x: number, d = 1) => `${(Math.round(x * 100 * 10 ** d) / 10 ** d).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })} %`;
const fmtInt = (n: number) => n.toLocaleString('fr-FR');

const STORE = 'poker.rangecalc.v1';
interface Saved {
  players: { mode: Mode; range: string; cards: number[] }[];
  board: number[];
  dead: number[];
}
function load(): { players: Player[]; board: number[]; dead: number[] } {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      if (Array.isArray(s.players) && s.players.length >= 2)
        return {
          players: s.players.slice(0, MAX_PLAYERS).map((p) => ({ mode: p.mode === 'hand' ? 'hand' : 'range', combos: parseRange(p.range ?? '').combos, cards: (p.cards ?? []).slice(0, 2) })),
          board: (s.board ?? []).slice(0, 5),
          dead: s.dead ?? [],
        };
    }
  } catch {
    /* rien d'enregistré */
  }
  return {
    players: [
      { mode: 'hand', combos: new Set(), cards: [51, 47] }, // A♠ K♠
      { mode: 'range', combos: parseRange('TT+, AQs+, AKo').combos, cards: [] },
    ],
    board: [],
    dead: [],
  };
}

const playerCombos = (p: Player): [number, number][] =>
  p.mode === 'hand' ? (p.cards.length === 2 ? [[p.cards[0], p.cards[1]]] : []) : [...p.combos].map(comboCards);

/** Lance le calcul dans un worker dédié, arrêté dès que l'entrée change. */
function useRangeEquity(input: RangeEquityInput | null, key: string) {
  const [res, setRes] = useState<(RangeEquityProgress & { key: string }) | null>(null);
  useEffect(() => {
    if (!input || typeof Worker === 'undefined') return;
    let w: Worker | null = null;
    const t = setTimeout(() => {
      w = new Worker(new URL('../engine/rangeEquity.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<RangeJobUpdate>) => {
        setRes({ ...e.data, key });
        if (e.data.done) w?.terminate();
      };
      w.postMessage({ id: 1, ...input } satisfies RangeJob);
    }, 180);
    return () => {
      clearTimeout(t);
      w?.terminate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return res;
}

function MiniCard({ c }: { c?: number }) {
  if (c === undefined) return <span className="mc empty" />;
  return (
    <span className={`mc ${red(c) ? 'red' : ''}`}>
      {rankLabel(c)}
      <i>{SUIT_SYMBOL[c & 3]}</i>
    </span>
  );
}

/** Choix de cartes précises : 4 couleurs × 13 rangs, sur deux lignes par couleur. */
function CardPicker({ selected, blocked, max, onToggle }: { selected: number[]; blocked: Set<number>; max: number; onToggle: (c: number) => void }) {
  const full = selected.length >= max;
  return (
    <div className="card-picker">
      {SUIT_ROWS.map((s) =>
        [0, 1].map((half) => (
          <div key={`${s}-${half}`} className="cp-row">
            {Array.from({ length: half === 0 ? 7 : 6 }, (_, j) => {
              const r = 12 - (half * 7 + j);
              const c = r * 4 + s;
              const on = selected.includes(c);
              const off = blocked.has(c) || (!on && full);
              return (
                <button key={c} className={`cp ${red(c) ? 'red' : ''} ${on ? 'on' : ''}`} disabled={blocked.has(c)} aria-pressed={on} onClick={() => onToggle(c)} data-off={off || undefined}>
                  {rankLabel(c)}
                  <i>{SUIT_SYMBOL[s]}</i>
                </button>
              );
            })}
          </div>
        )),
      )}
    </div>
  );
}

/** Grille 13 × 13 : un clic ou un glissé sélectionne / retire des classes de mains. */
function RangeGrid({ combos, color, onPaint }: { combos: Set<string>; color: string; onPaint: (names: string[], on: boolean) => void }) {
  const drag = useRef<{ on: boolean; seen: Set<string> } | null>(null);
  const cellAt = (x: number, y: number) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-n]')?.dataset.n;
  const down = (e: RPointerEvent) => {
    const n = cellAt(e.clientX, e.clientY);
    if (!n) return;
    e.preventDefault();
    const on = classFill(combos, n) < 1;
    drag.current = { on, seen: new Set([n]) };
    onPaint([n], on);
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const n = cellAt(e.clientX, e.clientY);
    if (!n || d.seen.has(n)) return;
    d.seen.add(n);
    onPaint([n], d.on);
  };
  const up = () => (drag.current = null);
  return (
    <div className="range-grid eq-grid" style={{ ['--pc' as string]: color }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {GRID_LABELS.map((_, r) =>
        GRID_LABELS.map((__, c) => {
          const n = gridName(r, c);
          const f = classFill(combos, n);
          return (
            <button key={n} data-n={n} className={`${f >= 1 ? 'on' : f > 0 ? 'part' : ''} ${r === c ? 'pair' : ''}`} style={f > 0 && f < 1 ? { ['--f' as string]: `${f * 100}%` } : undefined} tabIndex={-1}>
              {n}
            </button>
          );
        }),
      )}
    </div>
  );
}

export function EquityCalc() {
  const init = useMemo(load, []);
  const [players, setPlayers] = useState<Player[]>(init.players);
  const [board, setBoard] = useState<number[]>(init.board);
  const [dead, setDead] = useState<number[]>(init.dead);
  const [focus, setFocus] = useState<Focus>({ kind: 'player', i: 1 });
  const [draft, setDraft] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    try {
      const s: Saved = { players: players.map((p) => ({ mode: p.mode, range: formatRange(p.combos), cards: p.cards })), board, dead };
      localStorage.setItem(STORE, JSON.stringify(s));
    } catch {
      /* stockage indisponible : tant pis */
    }
  }, [players, board, dead]);

  const fi = focus.kind === 'player' ? Math.min(focus.i, players.length - 1) : -1;
  const cur = fi >= 0 ? players[fi] : null;

  // cartes déjà prises ailleurs (tableau, cartes mortes, mains précises des autres joueurs)
  const taken = (except: 'board' | 'dead' | number) => {
    const s = new Set<number>();
    if (except !== 'board') board.forEach((c) => s.add(c));
    if (except !== 'dead') dead.forEach((c) => s.add(c));
    players.forEach((p, i) => {
      if (i !== except && p.mode === 'hand') p.cards.forEach((c) => s.add(c));
    });
    return s;
  };

  const update = (i: number, f: (p: Player) => Player) => setPlayers((ps) => ps.map((p, j) => (j === i ? f(p) : p)));
  const setRange = (i: number, combos: Set<string>) => {
    update(i, (p) => ({ ...p, combos }));
    setDraft(null);
    setErrors([]);
  };
  const paint = (names: string[], on: boolean) => {
    if (fi < 0) return;
    update(fi, (p) => {
      const s = new Set(p.combos);
      for (const n of names)
        for (const k of classCombos(n)) {
          if (on) s.add(k);
          else s.delete(k);
        }
      return { ...p, combos: s };
    });
    setDraft(null);
    setErrors([]);
  };
  const setMode = (m: Mode) => {
    if (!cur || cur.mode === m) return;
    update(fi, (p) => {
      if (m === 'range' && p.cards.length === 2 && p.combos.size === 0) return { ...p, mode: m, combos: new Set([comboKey(p.cards[0], p.cards[1])]) };
      return { ...p, mode: m };
    });
  };
  const toggleIn = (list: number[], c: number, max: number) => (list.includes(c) ? list.filter((x) => x !== c) : list.length < max ? [...list, c] : list);
  const addPlayer = () => {
    if (players.length >= MAX_PLAYERS) return;
    setPlayers((ps) => [...ps, { mode: 'range', combos: topRange(1), cards: [] }]);
    setFocus({ kind: 'player', i: players.length });
  };
  const removePlayer = (i: number) => {
    if (players.length <= 2) return;
    setPlayers((ps) => ps.filter((_, j) => j !== i));
    if (fi >= i) setFocus({ kind: 'player', i: Math.max(0, fi - (fi > i ? 1 : 0)) });
  };
  const commitDraft = () => {
    if (draft === null || fi < 0) return;
    const r = parseRange(draft);
    update(fi, (p) => ({ ...p, combos: r.combos }));
    setErrors(r.errors);
    setDraft(null);
  };

  // entrée du calcul
  const input = useMemo<RangeEquityInput | null>(() => {
    const ps = players.map(playerCombos);
    if (ps.some((p) => p.length === 0)) return null;
    return { players: ps, board, dead };
  }, [players, board, dead]);
  const key = input ? JSON.stringify(input) : '';
  const res = useRangeEquity(input, key);
  const fresh = res && res.key === key;
  const shown = res && res.players.length === players.length && input ? res : null;
  const missing = players.findIndex((p) => playerCombos(p).length === 0);

  const rangeText = cur && cur.mode === 'range' ? (draft ?? formatRange(cur.combos)) : '';
  const share = cur ? cur.combos.size / 1326 : 0;

  let editor: ReactNode;
  if (focus.kind === 'board' || focus.kind === 'dead') {
    const isBoard = focus.kind === 'board';
    const list = isBoard ? board : dead;
    editor = (
      <>
        <div className="eq-ed-head">
          <b>{isBoard ? 'Tableau' : 'Cartes mortes'}</b>
          <span className="muted small">{isBoard ? 'flop, turn, river : jusqu’à 5 cartes' : 'cartes sorties du jeu (vues, brûlées…)'}</span>
          <button className="pill" onClick={() => (isBoard ? setBoard([]) : setDead([]))} disabled={list.length === 0}>Effacer</button>
        </div>
        <CardPicker selected={list} blocked={taken(focus.kind)} max={isBoard ? 5 : 12} onToggle={(c) => (isBoard ? setBoard((b) => toggleIn(b, c, 5)) : setDead((d) => toggleIn(d, c, 12)))} />
      </>
    );
  } else if (cur) {
    editor = (
      <>
        <div className="eq-ed-head">
          <b style={{ color: COLORS[fi] }}>J{fi + 1}</b>
          <div className="segmented small-seg eq-mode">
            <button className={cur.mode === 'range' ? 'on' : ''} onClick={() => setMode('range')}>Range</button>
            <button className={cur.mode === 'hand' ? 'on' : ''} onClick={() => setMode('hand')}>Main</button>
          </div>
          {cur.mode === 'range' && (
            <label className="eq-top">
              <input type="range" min={0} max={100} step={0.5} value={Math.round(share * 200) / 2} onChange={(e) => setRange(fi, topRange(Number(e.target.value) / 100))} aria-label="Top % des mains" />
              <span>{fmtPct(share, share > 0 && share < 0.1 ? 1 : 0)}</span>
            </label>
          )}
        </div>
        {cur.mode === 'range' ? (
          <>
            <RangeGrid combos={cur.combos} color={COLORS[fi]} onPaint={paint} />
            <div className="eq-text">
              <input
                value={rangeText}
                placeholder="ex. JJ+, AQs+, KQo, 15%"
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitDraft}
                onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                aria-label="Range en texte"
              />
              <button className="pill" onClick={() => setRange(fi, new Set())}>Vider</button>
              <button className="pill" onClick={() => setRange(fi, topRange(1))}>Tout</button>
            </div>
            {errors.length > 0 && <p className="eq-err">Non compris : {errors.join(', ')}</p>}
          </>
        ) : (
          <>
            <p className="muted small eq-hint">Choisis 2 cartes.</p>
            <CardPicker selected={cur.cards} blocked={taken(fi)} max={2} onToggle={(c) => update(fi, (p) => ({ ...p, cards: toggleIn(p.cards, c, 2) }))} />
          </>
        )}
      </>
    );
  }

  return (
    <div className="eqc">
      <section className="eq-editor">{editor}</section>

      <section className="eq-side">
        <div className="eq-players">
          {players.map((p, i) => {
            const r = shown?.players[i];
            const n = playerCombos(p).length;
            return (
              <div
                key={i}
                className={`eq-row ${fi === i ? 'focus' : ''}`}
                style={{ ['--pc' as string]: COLORS[i] }}
                onClick={() => setFocus({ kind: 'player', i })}
                role="button"
                tabIndex={0}
              >
                <span className="eq-tag">J{i + 1}</span>
                <span className="eq-what">
                  {p.mode === 'hand' ? (
                    <span className="eq-cards">
                      <MiniCard c={p.cards[0]} />
                      <MiniCard c={p.cards[1]} />
                    </span>
                  ) : (
                    <>
                      <span className="eq-range">{formatRange(p.combos) || 'range vide'}</span>
                      <small>
                        {fmtPct(p.combos.size / 1326)} · {fmtInt(n)} combo{n > 1 ? 's' : ''}
                      </small>
                    </>
                  )}
                </span>
                <span className={`eq-res ${fresh ? '' : 'stale'}`}>
                  <b>{r ? fmtPct(r.equity, 2) : '—'}</b>
                  {r && (
                    <small>
                      gagne {fmtPct(r.win)} · égalité {fmtPct(r.tie)}
                    </small>
                  )}
                </span>
                <i className="eq-bar" style={{ width: r ? `${r.equity * 100}%` : 0 }} />
                {players.length > 2 && (
                  <button
                    className="eq-x"
                    aria-label={`Retirer le joueur ${i + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removePlayer(i);
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="eq-boardline">
          <button className={`eq-slot ${focus.kind === 'board' ? 'focus' : ''}`} onClick={() => setFocus({ kind: 'board' })}>
            <span>Tableau</span>
            {[0, 1, 2, 3, 4].map((j) => <MiniCard key={j} c={board[j]} />)}
          </button>
          <button className={`eq-slot ${focus.kind === 'dead' ? 'focus' : ''}`} onClick={() => setFocus({ kind: 'dead' })}>
            <span>Mortes</span>
            {dead.length ? dead.slice(0, 4).map((c) => <MiniCard key={c} c={c} />) : <em>aucune</em>}
            {dead.length > 4 && <em>+{dead.length - 4}</em>}
          </button>
          <button className="pill" onClick={addPlayer} disabled={players.length >= MAX_PLAYERS}>+ Joueur</button>
        </div>

        <div className="eq-status">
          {missing >= 0 ? (
            <span>J{missing + 1} : {players[missing].mode === 'hand' ? 'choisis 2 cartes' : 'sélectionne au moins une main'}.</span>
          ) : res?.error && fresh ? (
            <span className="bad">{res.error}</span>
          ) : fresh && res ? (
            <>
              <span className="eq-prog">
                <i style={{ width: `${res.progress * 100}%` }} />
              </span>
              <span>
                {res.done ? (res.exact ? 'Calcul exact' : 'Estimation') : res.exact ? `Calcul exact… ${Math.round(res.progress * 100)} %` : 'Estimation…'} · {fmtInt(res.samples)} donnes
                {!res.exact && res.margin !== undefined && ` · ± ${fmtPct(res.margin, 2)}`}
              </span>
            </>
          ) : (
            <span className="muted">Calcul…</span>
          )}
        </div>

        {players.length <= 3 && (
        <p className="eq-help muted small">
          Touche un joueur pour modifier sa range : tape ou glisse sur la grille, règle le curseur « top % », ou écris-la (JJ+, AQs+, KQo, A5s-A2s, AhKh, 15%).
          Le tableau et les cartes mortes se choisissent carte par carte. Calcul exact quand c’est faisable, sinon estimation à ± 0,1 %.
        </p>
        )}
      </section>
    </div>
  );
}
