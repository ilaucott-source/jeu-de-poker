import { describe, expect, it } from 'vitest';
import { applyAction, startHand, type SeatInput } from './holdem';
import { betEV, continueRate, impliedOdds } from './foldEquity';
import { callShoveRange, pushRange } from './tourney';
import { outs } from './odds';
import type { Card } from './cards';

describe('fold equity, cotes implicites et tapis ou se coucher', () => {
  it('plus la mise est grosse, plus l’adversaire se couche', () => {
    expect(continueRate(0.25, false)).toBeGreaterThan(continueRate(0.4, false));
    expect(continueRate(0.33, true)).toBeGreaterThan(continueRate(0.33, false));
  });

  it('un semi-bluff avec un gros tirage est rentable grâce aux couchers', () => {
    const seats: SeatInput[] = [
      { id: 'h', name: 'Toi', stack: 2000 },
      { id: 'v', name: 'V', stack: 2000 },
    ];
    let h = startHand(seats, { structure: 'NL', smallBlind: 10, bigBlind: 20, buttonIndex: 0, seed: 11 });
    h = applyAction(h, { type: 'call' });
    h = applyAction(h, { type: 'check' });
    // on force un flop et des cartes : tirage couleur + quinte
    h = { ...h, board: ['Th', '9h', '2c'] as Card[], players: h.players.map((p, i) => (i === h.toAct ? { ...p, holeCards: ['Jh', '8h'] as Card[] } : p)) };
    const b = betEV(h, 30, 400, 3)!;
    expect(b.foldPct).toBeGreaterThan(0.25);
    expect(b.eqCalled).toBeGreaterThan(0.35);
    expect(b.ev).toBeGreaterThan(0);
  });

  it('cotes implicites : possibles avec des tapis profonds seulement', () => {
    const mk = (stack: number) => {
      let h = startHand([{ id: 'a', name: 'A', stack }, { id: 'b', name: 'B', stack }], { structure: 'NL', smallBlind: 10, bigBlind: 20, buttonIndex: 0, seed: 2 });
      h = applyAction(h, { type: 'call' });
      h = applyAction(h, { type: 'check' });
      h = { ...h, board: ['Th', '9h', '2c'] as Card[] };
      h = applyAction(h, { type: 'raise', to: 40 });
      return h;
    };
    expect(impliedOdds(mk(4000), 0.19)!.ok).toBe(true);
    expect(impliedOdds(mk(120), 0.19)!.ok).toBe(false);
  });

  it('ranges de Nash recalées (tête-à-tête) et effet des antes', () => {
    expect(pushRange('SB', 5, true)).toBeCloseTo(0.72, 1);
    expect(pushRange('SB', 10, true)).toBeCloseTo(0.585, 2);
    expect(pushRange('SB', 15, true)).toBeCloseTo(0.46, 1);
    expect(pushRange('SB', 20, true)).toBeCloseTo(0.4, 1);
    expect(callShoveRange(pushRange('SB', 10, true), 10)).toBeCloseTo(0.38, 1);
    expect(pushRange('SB', 10, true, 2.5)).toBeCloseTo(0.71, 1);
  });

  it('une carte qui double le tableau n’est pas un out', () => {
    const o = outs(['Ah', 'Kd'] as Card[], ['Qs', '7c', '2d'] as Card[]);
    expect(o.some((x) => x.card[0] === '7' || x.card[0] === '2' || x.card[0] === 'Q')).toBe(false);
    expect(o.filter((x) => x.card[0] === 'A' || x.card[0] === 'K').length).toBe(6);
  });
});
