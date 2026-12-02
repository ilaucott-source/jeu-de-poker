import type { Card } from './cards';
import { potTotal, type HandState } from './holdem';
import { estimateRanges, type RangeSpec } from './ranges';
import { equityFor, variantOf } from './variant';
import { stackInfo, stageOf } from './tourney';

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
  /** poids des jetons perdus en tournoi (1 en cash game) */
  bubbleFactor: number;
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
  // tournoi près de l'argent : perdre des jetons coûte plus que d'en gagner ne rapporte (facteur de bulle),
  // surtout pour les tapis moyens ; le gros tapis, qui couvre tout le monde, y est moins exposé
  const info = stageOf(state);
  const bubbleFactor = info && info.pressure > 0 ? 1 + info.pressure * (stackInfo(state, state.toAct).coversAll ? 0.15 : 0.5) : 1;
  const ev = foldAll * pot + (1 - foldAll) * (eqCalled * (finalPot - risk) - (1 - eqCalled) * risk * bubbleFactor);
  return { foldPct: foldAll, feNeed: risk / (risk + pot), eqCalled, ev, risk, opps, bubbleFactor };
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

/**
 * Cotes implicites d'un tirage : pour payer sans la cote, il faut gagner ensuite au moins
 * X = mise ÷ chances de gagner − (pot + mise) quand le tirage rentre. Possible seulement si
 * les tapis restants le permettent (on compte qu'on récupère environ un tiers du tapis effectif restant,
 * moins s'il ne reste qu'une carte).
 */
export function impliedOdds(state: HandState, winChance: number): { needed: number; available: number; ok: boolean } | null {
  if (state.toAct === null || winChance <= 0 || state.board.length >= 5) return null;
  const me = state.players[state.toAct];
  const toCall = Math.min(Math.max(0, state.currentBet - me.bet), me.stack);
  if (toCall <= 0) return null;
  const pot = potTotal(state);
  const needed = Math.max(0, toCall / winChance - (pot + toCall));
  const behindMe = me.stack - toCall;
  const behindOpp = Math.max(0, ...state.players.filter((p, i) => i !== state.toAct && !p.folded && !p.out).map((p) => p.stack));
  const available = Math.min(behindMe, behindOpp) * (state.board.length === 3 ? 0.33 : 0.25);
  return { needed, available, ok: available >= needed };
}
