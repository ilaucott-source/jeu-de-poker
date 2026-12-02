import type { Card } from './cards';
import { potTotal, type HandState } from './holdem';
import { estimateRanges, type RangeSpec } from './ranges';
import { equityFor, variantOf } from './variant';

/**
 * Fold equity : une mise rapporte de deux façons.
 *  1. les adversaires se couchent et tu ramasses le pot tout de suite ;
 *  2. ils paient, et tu gagnes encore une partie du temps (avec un tirage, par exemple).
 * EV(mise) = P(tous se couchent) × pot + P(on paie) × (équité contre ceux qui paient × pot final − mise).
 *
 * Après le flop, on estime qu'un adversaire paie à peu près comme le veut la cote qu'on lui offre
 * (fréquence minimale de défense) : plus la mise est grosse, plus il se couche. S'il a déjà montré
 * de la force dans le coup, il se couche moins. Ceux qui paient gardent le haut de leur range.
 */

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export interface OpponentFold {
  id: string;
  /** part de sa range avec laquelle il continue */
  cont: number;
}

export interface BetEV {
  /** probabilité que tout le monde se couche */
  foldPct: number;
  /** fréquence de couchers nécessaire pour un bluff pur (sans compter l'équité) */
  feNeed: number;
  /** équité estimée quand on est payé (contre le haut des ranges) */
  eqCalled: number;
  /** espérance de la mise, en jetons, mesurée à partir de maintenant (0 = se coucher) */
  ev: number;
  /** jetons que tu ajoutes au pot */
  risk: number;
  opps: OpponentFold[];
}

/** Part de sa range qu'un adversaire garde face à une mise dont la cote lui demande `need`. */
export function continueRate(need: number, shownStrength: boolean): number {
  return clamp(0.95 - 1.3 * need + (shownStrength ? 0.15 : 0), 0.1, 0.95);
}

/**
 * Espérance d'une mise ou d'une relance « à `to` » du joueur qui a la parole, fold equity comprise.
 * Après le flop seulement (avant, les ranges de relance et de tapis intègrent déjà les couchers).
 */
export function betEV(state: HandState, to: number, iterations = 300, seed = 7): BetEV | null {
  if (state.toAct === null || state.board.length < 3) return null;
  const variant = variantOf(state);
  if (variant === 'draw27') return null;
  const me = state.players[state.toAct];
  const hole = me.holeCards as Card[];
  const risk = Math.min(to, me.stack + me.bet) - me.bet;
  if (risk <= 0) return null;
  const pot = potTotal(state);
  const ranges = estimateRanges(state, me.id);
  if (!ranges.length) return null;
  const opps: OpponentFold[] = [];
  const specs: RangeSpec[] = [];
  let foldAll = 1;
  let biggestCall = 0;
  for (const r of ranges) {
    const p = state.players.find((x) => x.id === r.id)!;
    const vCall = Math.min(Math.max(0, me.bet + risk - p.bet), p.stack);
    let cont: number;
    if (p.stack === 0 || vCall === 0) cont = 1; // déjà à tapis : il ne peut plus se coucher
    else {
      const need = vCall / (pot + risk + vCall);
      const shown = state.log.some((a) => a.playerId === p.id && a.street !== 'preflop' && (a.type === 'bet' || a.type === 'raise'));
      cont = continueRate(need, shown);
    }
    opps.push({ id: r.id, cont });
    foldAll *= 1 - cont;
    biggestCall = Math.max(biggestCall, vCall);
    specs.push({ top: Math.max(0.02, r.top * cont), post: r.post });
  }
  const eqCalled = equityFor(variant, hole, state.board, specs, iterations, seed);
  const finalPot = pot + risk + biggestCall;
  const ev = foldAll * pot + (1 - foldAll) * (eqCalled * finalPot - risk);
  return { foldPct: foldAll, feNeed: risk / (risk + pot), eqCalled, ev, risk, opps };
}

/** Espérance des options passives, pour comparer : se coucher = 0, suivre = équité × pot final − mise. */
export function passiveEV(state: HandState, equity: number): number {
  if (state.toAct === null) return 0;
  const me = state.players[state.toAct];
  const toCall = Math.min(Math.max(0, state.currentBet - me.bet), me.stack);
  const pot = potTotal(state);
  // parole : on ne réalise pas toute son équité (on se couche parfois avant l'abattage)
  if (toCall === 0) return equity * pot * 0.85;
  return Math.max(0, equity * (pot + toCall) - toCall);
}
