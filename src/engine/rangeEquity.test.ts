import { describe, expect, it } from 'vitest';
import type { Card } from './cards';
import { createRng } from './cards';
import { bestScore } from './evaluator';
import { evalCards, rangeEquity, prepare, EXACT_LIMIT } from './rangeEquity';
import { cardInt, cardStr, comboCards, formatRange, parseRange, topRange } from './rangeText';

const cards = (s: string) => s.split(' ').map(cardInt);
const hand = (s: string): [number, number][] => [cards(s) as [number, number]];
const range = (s: string) => [...parseRange(s).combos].map(comboCards);

describe('évaluation rapide de 7 cartes', () => {
  it('classe les mains comme l’évaluateur du jeu', () => {
    const rng = createRng(42);
    for (let t = 0; t < 4000; t++) {
      const deck = Array.from({ length: 52 }, (_, i) => i);
      for (let i = 51; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const a = deck.slice(0, 7);
      const b = [...deck.slice(2, 7), deck[7], deck[8]];
      const fast = Math.sign(evalCards(a, 7) - evalCards(b, 7));
      const ref = Math.sign(bestScore(a.map(cardStr) as Card[]) - bestScore(b.map(cardStr) as Card[]));
      expect(fast).toBe(ref);
    }
  });
});

describe('syntaxe des ranges', () => {
  it('lit les notations usuelles', () => {
    expect(parseRange('JJ+').combos.size).toBe(24);
    expect(parseRange('AQs+').combos.size).toBe(8);
    expect(parseRange('AK').combos.size).toBe(16);
    expect(parseRange('A5s-A2s').combos.size).toBe(16);
    expect(parseRange('22-44').combos.size).toBe(18);
    expect(parseRange('AhKh, 10s9s').combos.size).toBe(2);
    expect(parseRange('aléatoire').combos.size).toBe(1326);
    expect(parseRange('ak, kqO').combos.size).toBe(28);
    expect(parseRange('JJ+, XYZ').errors).toEqual(['XYZ']);
  });
  it('réécrit une range de façon compacte', () => {
    expect(formatRange(parseRange('QQ+, AKs, AQs, KQo, 77-55, A5s-A3s').combos)).toBe('QQ+, 77-55, AQs+, A5s-A3s, KQo');
    expect(formatRange(parseRange('AhKh').combos)).toBe('AhKh');
  });
  it('top X %', () => {
    const t = topRange(0.1);
    expect(Math.abs(t.size - 133)).toBeLessThan(13);
    expect(parseRange('10%').combos.size).toBe(t.size);
  });
});

describe('équité', () => {
  it('AA contre KK (calcul exact)', () => {
    const r = rangeEquity({ players: [hand('Ac Ad'), hand('Kh Ks')], board: [], dead: [] });
    expect(r.exact).toBe(true);
    expect(r.samples).toBe(1712304);
    expect(r.players[0].equity).toBeCloseTo(0.8126, 3);
  });
  it('tirage couleur contre top paire au flop', () => {
    const r = rangeEquity({ players: [hand('Ah Kh'), hand('Qs Qc')], board: cards('Qh 7h 2d'), dead: [] });
    expect(r.exact).toBe(true);
    expect(r.samples).toBe(990);
    expect(r.players[0].equity).toBeGreaterThan(0.2);
    expect(r.players[0].equity).toBeLessThan(0.3);
  });
  it('l’estimation rejoint le calcul exact', () => {
    const input = { players: [hand('Ah Kh'), range('QQ+, AKo')], board: cards('Th 7h 2c'), dead: [] };
    const ex = rangeEquity(input);
    expect(ex.exact).toBe(true);
    const mc = rangeEquity(input, { forceMonteCarlo: true, seed: 3, target: 0.004 });
    expect(Math.abs(mc.players[0].equity - ex.players[0].equity)).toBeLessThan(0.01);
  });
  it('AKo contre une range de 3-bet à trois joueurs (estimation)', () => {
    const input = { players: [hand('As Kd'), range('QQ+, AKs'), range('22+')], board: [], dead: [] };
    expect(prepare(input).exactCost).toBeGreaterThan(EXACT_LIMIT);
    const r = rangeEquity(input, { seed: 9, target: 0.005 });
    expect(r.exact).toBe(false);
    const sum = r.players.reduce((a, p) => a + p.equity, 0);
    expect(sum).toBeCloseTo(1, 6);
  });
  it('signale les mains impossibles', () => {
    expect(rangeEquity({ players: [hand('Ac Ad'), hand('Ac Kd')], board: [], dead: [] }).error).toBeTruthy();
    expect(rangeEquity({ players: [hand('Ac Ad'), range('AA')], board: [], dead: cards('Ah') }).error).toBeTruthy();
  });
});
