import { potTotal, type HandState } from './holdem';

/**
 * Dynamiques de tournoi : stade, tapis en grosses blinds, bulle et ICM.
 *
 * ICM (Independent Chip Model, Malmuth-Harville) : la valeur d'un tapis en argent
 * n'est pas proportionnelle aux jetons. Perdre ses jetons coûte plus que ce qu'en gagner
 * rapporte, surtout près des places payées : il faut donc plus d'équité pour payer un tapis.
 */

export type Stage = 'early' | 'middle' | 'late' | 'near-bubble' | 'bubble' | 'itm' | 'headsup';

export const STAGE_FR: Record<Stage, string> = {
  early: 'Début de tournoi',
  middle: 'Milieu de tournoi',
  late: 'Fin de tournoi (blinds élevées)',
  'near-bubble': 'Approche de la bulle',
  bubble: 'Bulle',
  itm: 'Dans l’argent',
  headsup: 'Tête-à-tête final',
};

export interface StageInfo {
  stage: Stage;
  label: string;
  alive: number;
  paid: number;
  /** tapis moyen des joueurs encore en lice, en grosses blinds */
  avgBB: number;
  /** pression ICM de 0 (aucune) à 1 (bulle) */
  pressure: number;
  payouts: number[];
}

/** Gains des joueurs encore en lice selon l'ICM (même unité que payouts). */
export function icmValues(stacks: number[], payouts: number[]): number[] {
  const n = stacks.length;
  const total = stacks.reduce((a, b) => a + b, 0);
  const res = new Array(n).fill(0);
  if (!total) return res;
  const places = Math.min(payouts.length, n);
  // memo[mask] = probabilité d'atteindre l'état où les joueurs de mask ont pris les premières places
  const memo = new Map<number, number>();
  memo.set(0, 1);
  const order: number[][] = [[0]];
  for (let k = 0; k < places; k++) {
    const next = new Set<number>();
    for (const mask of order[k]) {
      const p = memo.get(mask)!;
      let rest = 0;
      for (let i = 0; i < n; i++) if (!(mask & (1 << i))) rest += stacks[i];
      if (rest <= 0) continue;
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i) || stacks[i] <= 0) continue;
        const q = (p * stacks[i]) / rest;
        res[i] += q * payouts[k];
        const m2 = mask | (1 << i);
        memo.set(m2, (memo.get(m2) ?? 0) + q);
        next.add(m2);
      }
    }
    order.push([...next]);
  }
  return res;
}

const alivePlayers = (h: HandState) => h.players.filter((p) => !p.out && p.stack + p.committed > 0);

/** Stade du tournoi pour cette main, ou null en cash game. */
export function stageOf(h: HandState): StageInfo | null {
  const pay = h.config.tourney?.payouts;
  if (!pay) return null;
  const alive = alivePlayers(h);
  const n = alive.length;
  const paid = Math.min(pay.length, h.players.length);
  const avgBB = alive.reduce((a, p) => a + p.stack + p.committed, 0) / Math.max(1, n) / h.config.bigBlind;
  let stage: Stage;
  let pressure = 0;
  if (n <= 2) stage = 'headsup';
  else if (n <= paid) {
    stage = 'itm';
    pressure = paid > 1 ? 0.45 : 0;
  } else if (n === paid + 1 && paid > 1) {
    stage = 'bubble';
    pressure = 1;
  } else if (n === paid + 2 && paid > 1) {
    stage = 'near-bubble';
    pressure = 0.6;
  } else if (avgBB >= 40) stage = 'early';
  else if (avgBB >= 20) stage = 'middle';
  else stage = 'late';
  if (paid <= 1) pressure = 0; // le gagnant prend tout : pas d'ICM
  return { stage, label: STAGE_FR[stage], alive: n, paid, avgBB, pressure, payouts: pay.slice(0, paid) };
}

/**
 * Tapis effectif (en BB) d'un joueur face aux adversaires encore dans le coup :
 * le plus petit entre son tapis et celui du plus gros adversaire. C'est le maximum
 * qu'il peut gagner ou perdre sur la main, et c'est lui qui décide de la stratégie.
 */
export function effectiveBB(h: HandState, idx: number): number {
  const me = h.players[idx];
  const mine = me.stack + me.bet;
  const others = h.players.filter((p, i) => i !== idx && !p.out && !p.folded).map((p) => p.stack + p.bet);
  const biggest = others.length ? Math.max(...others) : mine;
  return Math.min(mine, biggest) / h.config.bigBlind;
}

const ordFr = (n: number) => (n === 1 ? '1er' : `${n}e`);

export interface StackInfo {
  /** ton vrai tapis, en BB */
  bb: number;
  /** tapis effectif, en BB : le maximum que tu peux gagner ou perdre sur cette main */
  effBB: number;
  /** rang parmi les joueurs encore en lice (1 = plus gros tapis) */
  rank: number;
  alive: number;
  /** tu as plus de jetons que tous les adversaires encore dans le coup */
  coversAll: boolean;
}

/** Tapis réel, rang et tapis effectif d'un joueur (pour les libellés). */
export function stackInfo(h: HandState, idx: number): StackInfo {
  const total = (i: number) => h.players[i].stack + h.players[i].committed;
  const alive = h.players.map((_, i) => i).filter((i) => !h.players[i].out && total(i) > 0);
  const mine = total(idx);
  const rank = 1 + alive.filter((i) => i !== idx && total(i) > mine).length;
  const effBB = effectiveBB(h, idx);
  const bb = mine / h.config.bigBlind;
  return { bb, effBB, rank, alive: Math.max(alive.length, 1), coversAll: effBB < bb - 0.5 };
}

/** « 1er sur 5 », « 3e sur 5 ». */
export const rankFr = (s: StackInfo) => `${ordFr(s.rank)} sur ${s.alive}`;

/** Étiquette courte pour l'analyse : « Bulle · tapis 33 BB (1er sur 5) · effectif 10 BB ». */
export function stageTag(info: StageInfo, h: HandState, idx: number): string {
  const s = stackInfo(h, idx);
  const eff = Math.round(s.effBB) !== Math.round(s.bb) ? ` · effectif ${Math.round(s.effBB)} BB` : '';
  return `${info.label} · tapis ${Math.round(s.bb)} BB (${rankFr(s)})${eff}`;
}

export interface CallPrice {
  /** équité nécessaire en jetons (cote du pot) */
  chip: number;
  /** équité nécessaire en tenant compte de l'ICM */
  icm: number;
}

/**
 * Équité nécessaire pour suivre un tapis (ou une grosse mise) face à un adversaire,
 * en jetons et selon l'ICM. Les autres joueurs sont supposés se coucher.
 */
export function callPrice(h: HandState, heroIdx: number, villainIdx: number): CallPrice {
  const me = h.players[heroIdx];
  const v = h.players[villainIdx];
  const risk = Math.min(h.currentBet - me.bet, me.stack);
  const excess = Math.max(0, v.bet - (me.bet + risk));
  const pot = potTotal(h) - excess;
  const chip = risk > 0 ? risk / (pot + risk) : 0;
  const info = stageOf(h);
  if (!info || info.pressure === 0 || risk <= 0) return { chip, icm: chip };
  const alive = h.players.map((p, i) => ({ p, i })).filter((x) => !x.p.out && x.p.stack + x.p.committed > 0);
  const base = alive.map((x) => x.p.stack);
  const hi = alive.findIndex((x) => x.i === heroIdx);
  const vi = alive.findIndex((x) => x.i === villainIdx);
  if (hi < 0 || vi < 0) return { chip, icm: chip };
  // jetons déjà au milieu : ils vont au gagnant du coup
  const fold = [...base];
  fold[vi] = v.stack + pot + excess;
  const win = [...base];
  win[hi] = me.stack + pot;
  win[vi] = v.stack + excess;
  const lose = [...base];
  lose[hi] = me.stack - risk;
  lose[vi] = v.stack + excess + pot + risk;
  const val = (s: number[]) => icmValues(s.map((x) => Math.max(0, x)), info.payouts)[hi];
  const vf = val(fold);
  const vw = val(win);
  const vl = val(lose);
  if (vw - vl <= 1e-9) return { chip, icm: chip };
  const icm = Math.min(0.95, Math.max(chip, (vf - vl) / (vw - vl)));
  return { chip, icm };
}

/* ---------- Tapis ou se coucher (push/fold) ---------- */

/**
 * Part des mains à pousser à tapis, premier à parler, selon la position et le tapis effectif.
 * Calé sur les tables de Nash en tête-à-tête sans ante (petite blind : 72 % à 5 BB, 62 % à 8 BB,
 * 58 % à 10 BB, 54 % à 12 BB, 46 % à 15 BB, 40 % à 20 BB) ; plus il reste de joueurs derrière, plus c'est serré.
 * Les antes gonflent le pot : avec une ante de grosse blind, 58 % devient ~71 % à 10 BB.
 */
const PUSH_BASE: Record<string, number> = { SB: 0.57, BTN: 0.36, CO: 0.27, HJ: 0.21, MP: 0.17, 'UTG+1': 0.13, UTG: 0.14, 'UTG*': 0.11, BB: 0.57 };

/**
 * Tables de Nash en tête-à-tête sans ante (part des 1 326 combinaisons), de 2 à 20 BB :
 * petite blind qui pousse, grosse blind qui paie. Sources : JarvisPoker (2-15 BB), PokerLevelUp (20 BB).
 * À 2 BB, même la petite blind se couche avec les pires mains (32o, 72o…) : payer est gratuit ou presque
 * pour la grosse blind, qui paie tout, et ces mains n'ont pas assez d'équité (il faut 0,5 − 0,25 / tapis).
 */
const NASH_HU: [number, number, number][] = [
  [2, 0.903, 1],
  [3, 0.786, 0.928],
  [4, 0.744, 0.747],
  [5, 0.72, 0.635],
  [6, 0.683, 0.549],
  [7, 0.669, 0.49],
  [8, 0.623, 0.455],
  [9, 0.611, 0.415],
  [10, 0.589, 0.383],
  [12, 0.538, 0.334],
  [15, 0.463, 0.288],
  [20, 0.4, 0.22],
  [30, 0.3, 0.15],
];

/** Interpolation dans la table de Nash : [pousser, payer] en tête-à-tête. */
function nashHU(effBB: number): [number, number] {
  const s = Math.max(2, effBB);
  if (s >= 30) return [0.3 * Math.pow(30 / s, 0.6), 0.15 * Math.pow(30 / s, 0.6)];
  for (let i = 1; i < NASH_HU.length; i++) {
    const [b0, p0, c0] = NASH_HU[i - 1];
    const [b1, p1, c1] = NASH_HU[i];
    if (s <= b1) {
      const t = (s - b0) / (b1 - b0);
      return [p0 + (p1 - p0) * t, c0 + (c1 - c0) * t];
    }
  }
  return [0.3, 0.15];
}

/** Effet des antes : `potBB` = blinds + antes au milieu avant toute action, en BB (1,5 sans ante). */
const anteFactor = (potBB: number, k: number) => Math.pow(Math.max(1.5, potBB) / 1.5, k);

export function pushRange(pos: string, effBB: number, headsUp: boolean, potBB = 1.5): number {
  // plus il reste de joueurs derrière, plus c'est serré : même courbe, base plus basse
  const base = headsUp ? 1 : (PUSH_BASE[pos] ?? 0.2) / 0.589;
  return Math.min(0.95, nashHU(effBB)[0] * base * anteFactor(potBB, 0.4));
}

/** Part des mains avec lesquelles payer un tapis adverse (Nash : 38 % contre 59 % à 10 BB, tout à 2 BB). */
export function callShoveRange(shoverRange: number, effBB: number, potBB = 1.5): number {
  // contre un pousseur plus serré que Nash, on paie plus serré (et inversement)
  const [push, call] = nashHU(effBB);
  const adj = Math.pow(shoverRange / push, 0.6);
  return Math.min(1, Math.max(0.03, call * adj * anteFactor(potBB, 0.25)));
}

/** Blinds et antes au milieu au début de la main, en grosses blinds. */
export function deadMoneyBB(h: HandState): number {
  const n = h.players.filter((p) => !p.out).length;
  return (h.config.smallBlind + h.config.bigBlind + (h.config.ante ?? 0) * n) / h.config.bigBlind;
}
