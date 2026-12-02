/* ---------- Équité main / range contre ranges (équivalent de PokerStove, Hold'em) ----------
 * Calcul exact (toutes les donnes) quand c'est raisonnable, sinon estimation Monte-Carlo.
 * Cartes en entiers 0..51 (rang × 4 + couleur), voir rangeText.ts.
 */

/* ----- Évaluation rapide de 7 cartes (score comparable : plus grand = meilleur) ----- */

const STRAIGHT = new Int8Array(8192).fill(-1); // carte haute de la meilleure quinte d'un masque de rangs
for (let m = 0; m < 8192; m++) {
  for (let hi = 12; hi >= 4; hi--) {
    const need = 0x1f << (hi - 4);
    if ((m & need) === need) {
      STRAIGHT[m] = hi;
      break;
    }
  }
  if (STRAIGHT[m] < 0 && (m & 0x100f) === 0x100f) STRAIGHT[m] = 3; // roue A-2-3-4-5
}
const BITS = new Uint8Array(8192);
for (let m = 1; m < 8192; m++) BITS[m] = BITS[m >> 1] + (m & 1);
/** Garde les n bits les plus hauts d'un masque. */
function topBits(m: number, n: number): number {
  let out = 0;
  for (let r = 12; r >= 0 && n > 0; r--)
    if (m & (1 << r)) {
      out |= 1 << r;
      n--;
    }
  return out;
}
const CAT = 1 << 22;
const cnt = new Uint8Array(13);
const suitMask = new Int32Array(4);

/** Score de 5 à 7 cartes. */
export function evalCards(cards: ArrayLike<number>, n: number): number {
  suitMask[0] = suitMask[1] = suitMask[2] = suitMask[3] = 0;
  cnt.fill(0);
  let ranks = 0;
  for (let i = 0; i < n; i++) {
    const c = cards[i];
    const r = c >> 2;
    suitMask[c & 3] |= 1 << r;
    cnt[r]++;
    ranks |= 1 << r;
  }
  // avec 7 cartes, une couleur exclut le carré et le full
  for (let s = 0; s < 4; s++) {
    const sm = suitMask[s];
    if (BITS[sm] >= 5) {
      const sf = STRAIGHT[sm];
      return sf >= 0 ? 8 * CAT + sf : 5 * CAT + topBits(sm, 5);
    }
  }
  let quad = -1;
  let t1 = -1;
  let t2 = -1;
  let p1 = -1;
  let p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const k = cnt[r];
    if (k === 4) quad = r;
    else if (k === 3) {
      if (t1 < 0) t1 = r;
      else if (t2 < 0) t2 = r;
    } else if (k === 2) {
      if (p1 < 0) p1 = r;
      else if (p2 < 0) p2 = r;
    }
  }
  if (quad >= 0) return 7 * CAT + (quad << 4) + (31 - Math.clz32(ranks & ~(1 << quad)));
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 * CAT + (t1 << 4) + Math.max(t2, p1);
  const st = STRAIGHT[ranks];
  if (st >= 0) return 4 * CAT + st;
  if (t1 >= 0) return 3 * CAT + (t1 << 13) + topBits(ranks & ~(1 << t1), 2);
  if (p2 >= 0) return 2 * CAT + (p1 * 13 + p2) * 8192 + topBits(ranks & ~(1 << p1) & ~(1 << p2), 1);
  if (p1 >= 0) return CAT + (p1 << 13) + topBits(ranks & ~(1 << p1), 3);
  return topBits(ranks, 5);
}

/* ----- Calcul ----- */

export interface RangeEquityInput {
  /** pour chaque joueur, ses combinaisons possibles (paires de cartes) */
  players: [number, number][][];
  board: number[];
  dead: number[];
}

export interface PlayerResult {
  equity: number;
  win: number;
  tie: number;
  /** combinaisons encore possibles (sans les cartes du board et les cartes mortes) */
  combos: number;
}

export interface RangeEquityProgress {
  exact: boolean;
  /** nombre de donnes (exact) ou de tirages (estimation) déjà comptés */
  samples: number;
  /** avancement 0..1 */
  progress: number;
  done: boolean;
  players: PlayerResult[];
  /** marge d'erreur à 95 % (estimation) */
  margin?: number;
  error?: string;
}

function choose(n: number, k: number): number {
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return Math.round(r);
}

/** Prépare l'entrée : retire les combinaisons impossibles, vérifie qu'il reste de quoi jouer. */
export function prepare(input: RangeEquityInput) {
  const known = new Uint8Array(52);
  for (const c of [...input.board, ...input.dead]) known[c] = 1;
  const players = input.players.map((p) => {
    const seen = new Set<number>();
    const out: [number, number][] = [];
    for (const [a, b] of p) {
      if (a === b || known[a] || known[b]) continue;
      const key = a < b ? a * 52 + b : b * 52 + a;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push([a, b]);
    }
    return out;
  });
  const deck: number[] = [];
  for (let c = 0; c < 52; c++) if (!known[c]) deck.push(c);
  const k = 5 - input.board.length;
  const boards = choose(deck.length, k);
  const sizes = players.map((p) => p.length);
  const tuples = sizes.reduce((a, b) => a * b, 1);
  const sum = sizes.reduce((a, b) => a + b, 0);
  // coût d'un calcul exact (évaluations + comparaisons)
  const exactCost = boards * (sum * 3 + tuples * players.length);
  return { players, deck, k, boards, exactCost };
}

export const EXACT_LIMIT = 6e7;

/** Moteur pas à pas : run(budgetMs) avance le calcul et renvoie l'état. */
export function createRangeEquity(input: RangeEquityInput, opts: { forceMonteCarlo?: boolean; maxSamples?: number; target?: number; seed?: number } = {}) {
  const n = input.players.length;
  const { players, deck, k, boards, exactCost } = prepare(input);
  const board = input.board;
  const eq = new Float64Array(n);
  const win = new Float64Array(n);
  const tie = new Float64Array(n);
  let samples = 0;
  const exact = !opts.forceMonteCarlo && exactCost <= EXACT_LIMIT;
  const combos = players.map((p) => p.length);
  const emptyIdx = combos.findIndex((c) => c === 0);
  let error: string | undefined = n < 2 ? 'Il faut au moins deux joueurs.' : emptyIdx >= 0 ? `Le joueur ${emptyIdx + 1} n’a aucune main possible.` : undefined;
  let done = !!error;

  const result = (progress: number): RangeEquityProgress => {
    const tot = samples || 1;
    const res = players.map((_, i) => ({ equity: eq[i] / tot, win: win[i] / tot, tie: tie[i] / tot, combos: combos[i] }));
    let margin: number | undefined;
    if (!exact && samples > 0) margin = Math.max(...res.map((r) => 1.96 * Math.sqrt(Math.max(r.equity * (1 - r.equity), 0.0025) / samples)));
    return { exact, samples, progress, done, players: res, margin, error };
  };

  const scores = new Int32Array(n);
  const hand = new Int32Array(7);
  /** Répartit le pot d'une donne. */
  function settle() {
    let best = -1;
    let nb = 0;
    for (let i = 0; i < n; i++) {
      if (scores[i] > best) {
        best = scores[i];
        nb = 1;
      } else if (scores[i] === best) nb++;
    }
    for (let i = 0; i < n; i++)
      if (scores[i] === best) {
        eq[i] += 1 / nb;
        if (nb === 1) win[i]++;
        else tie[i]++;
      }
    samples++;
  }

  /* --- exact : on parcourt les tableaux, puis toutes les combinaisons compatibles --- */
  const full = new Int32Array(5);
  for (let i = 0; i < board.length; i++) full[i] = board[i];
  const idx = new Int32Array(k); // indices dans deck de la complétion en cours
  for (let i = 0; i < k; i++) idx[i] = i;
  let boardsDone = 0;
  let finished = false;
  const used = new Uint8Array(52);
  const pScores = players.map((p) => new Int32Array(p.length));

  function nextBoard(): boolean {
    if (k === 0) return boardsDone === 0;
    if (boardsDone === 0) return true;
    let i = k - 1;
    while (i >= 0 && idx[i] === deck.length - k + i) i--;
    if (i < 0) return false;
    idx[i]++;
    for (let j = i + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
    return true;
  }
  function walk(p: number) {
    if (p === n) {
      settle();
      return;
    }
    const list = players[p];
    const sc = pScores[p];
    for (let j = 0; j < list.length; j++) {
      const s = sc[j];
      if (s < 0) continue;
      const [a, b] = list[j];
      if (used[a] || used[b]) continue;
      used[a] = used[b] = 1;
      scores[p] = s;
      walk(p + 1);
      used[a] = used[b] = 0;
    }
  }
  function exactStep() {
    if (!nextBoard()) {
      finished = true;
      return;
    }
    for (let i = 0; i < k; i++) full[board.length + i] = deck[idx[i]];
    for (let i = 0; i < 5; i++) {
      used[full[i]] = 1;
      hand[i] = full[i];
    }
    for (let p = 0; p < n; p++) {
      const list = players[p];
      const sc = pScores[p];
      for (let j = 0; j < list.length; j++) {
        const [a, b] = list[j];
        if (used[a] || used[b]) sc[j] = -1;
        else {
          hand[5] = a;
          hand[6] = b;
          sc[j] = evalCards(hand, 7);
        }
      }
    }
    for (let i = 0; i < 5; i++) used[full[i]] = 0;
    walk(0);
    boardsDone++;
  }

  /* --- estimation : tirages au hasard --- */
  let seed = (opts.seed ?? (Math.random() * 2 ** 31) | 0) || 1;
  const rnd = (m: number) => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % m;
  };
  let failures = 0;
  const chosen = new Int32Array(2 * n);
  function mcStep(): boolean {
    // une combinaison par joueur, au hasard ; on recommence tout en cas de conflit (tirage uniforme)
    let ok = true;
    let m = 0;
    for (let p = 0; p < n && ok; p++) {
      const [a, b] = players[p][rnd(players[p].length)];
      if (used[a] || used[b]) ok = false;
      else {
        used[a] = used[b] = 1;
        chosen[m++] = a;
        chosen[m++] = b;
      }
    }
    if (!ok) {
      for (let i = 0; i < m; i++) used[chosen[i]] = 0;
      return false;
    }
    for (let i = 0; i < board.length; i++) hand[i] = board[i];
    for (let i = board.length; i < 5; i++) {
      let c: number;
      do c = deck[rnd(deck.length)];
      while (used[c]);
      used[c] = 1;
      hand[i] = c;
    }
    const b5 = [hand[0], hand[1], hand[2], hand[3], hand[4]];
    for (let p = 0; p < n; p++) {
      hand[5] = chosen[2 * p];
      hand[6] = chosen[2 * p + 1];
      scores[p] = evalCards(hand, 7);
    }
    for (let i = board.length; i < 5; i++) used[b5[i]] = 0;
    for (let i = 0; i < m; i++) used[chosen[i]] = 0;
    settle();
    return true;
  }

  const maxSamples = opts.maxSamples ?? 4e6;
  const target = opts.target ?? 0.001; // marge visée : ± 0,1 %

  function run(budgetMs: number): RangeEquityProgress {
    if (done) return result(1);
    const t0 = Date.now();
    if (exact) {
      while (!finished) {
        for (let i = 0; i < 64 && !finished; i++) exactStep();
        if (Date.now() - t0 > budgetMs) break;
      }
      if (finished) {
        done = true;
        if (samples === 0) error = 'Ces mains ne peuvent pas se rencontrer (cartes en double).';
      }
      return result(finished ? 1 : boardsDone / boards);
    }
    let r = result(0);
    do {
      for (let i = 0; i < 2000; i++) {
        if (mcStep()) failures = 0;
        else if (++failures > 20000) {
          done = true;
          error = 'Ces ranges se chevauchent trop : impossible de distribuer les mains.';
          return result(1);
        }
      }
      r = result(0);
      if (samples >= maxSamples || (samples >= 20000 && (r.margin ?? 1) <= target)) {
        done = true;
        r.done = true;
      }
    } while (!done && Date.now() - t0 <= budgetMs);
    r.progress = done ? 1 : Math.min(0.99, Math.max(samples / maxSamples, (target / (r.margin ?? 1)) ** 2));
    return r;
  }

  return { run, exact };
}

/** Calcul complet, d'un seul tenant (tests et petits calculs). */
export function rangeEquity(input: RangeEquityInput, opts: { forceMonteCarlo?: boolean; maxSamples?: number; target?: number; seed?: number } = {}): RangeEquityProgress {
  const eng = createRangeEquity(input, opts);
  let r = eng.run(1e9);
  while (!r.done) r = eng.run(1e9);
  return r;
}
