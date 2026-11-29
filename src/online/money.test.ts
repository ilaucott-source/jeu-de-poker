import { describe, expect, it } from 'vitest';
import { settle, transfersFor } from './money';
import { HostCore } from './hostCore';
import type { CashGameOptions } from '../game/useCashGame';

const m = { buyIn: 10, addOn: { price: 10, chips: 1500, untilLevel: 3 } };

describe('caisse entre amis', () => {
  it('cash game : la caisse est partagée au prorata des jetons, total exact', () => {
    const r = settle({ a: { name: 'Laurent', buyIns: 1, addOns: 0 }, b: { name: 'Paul', buyIns: 2, addOns: 0 }, c: { name: 'Julie', buyIns: 1, addOns: 0 } }, m, 'cash', { a: 500, b: 100, c: 400 });
    expect(r.pool).toBe(40);
    expect(r.rows.reduce((s, x) => s + x.gets, 0)).toBeCloseTo(40);
    expect(r.rows.find((x) => x.uid === 'a')!.gets).toBe(20);
    expect(r.rows.find((x) => x.uid === 'b')!.net).toBe(-16);
    const t = r.transfers.reduce((s, x) => s + x.amount, 0);
    expect(t).toBeCloseTo(16);
  });

  it('tournoi : gains selon le classement entre amis', () => {
    const ledger = { a: { name: 'A', buyIns: 1, addOns: 1 }, b: { name: 'B', buyIns: 1, addOns: 0 }, c: { name: 'C', buyIns: 1, addOns: 0 }, d: { name: 'D', buyIns: 1, addOns: 0 } };
    const r = settle(ledger, m, 'tournament', { a: 3000, b: 2000, c: 0, d: 0 }, { c: 5, d: 7 });
    expect(r.pool).toBe(50);
    expect(r.rows.map((x) => x.uid)).toEqual(['a', 'b', 'c', 'd']);
    expect(r.rows[0].gets).toBeCloseTo(32.5);
    expect(r.rows[1].gets).toBeCloseTo(17.5);
    expect(r.rows[2].gets).toBe(0);
  });

  it('virements : chacun est remboursé', () => {
    const t = transfersFor([{ name: 'A', net: 25 }, { name: 'B', net: -10 }, { name: 'C', net: -15 }]);
    expect(t).toEqual([{ from: 'C', to: 'A', amount: 15 }, { from: 'B', to: 'A', amount: 10 }]);
  });

  it('hôte : entrées, recaves et add-ons comptés', () => {
    const opts: CashGameOptions = { mode: 'tournament', structure: 'NL', bigBlind: 2, buyInBB: 100, bots: 3, level: 'moyen', speed: 'normal', pace: 'rapide', timer: 'normal' };
    const core = HostCore.create(opts, [{ uid: 'A', name: 'Laurent' }, { uid: 'B', name: 'Paul' }], Math.random, m);
    expect(core.s.ledger).toEqual({ A: { name: 'Laurent', buyIns: 1, addOns: 0 }, B: { name: 'Paul', buyIns: 1, addOns: 0 } });
    expect(core.requestAddOn('B')).toBe(true);
    expect(core.s.ledger!.B.addOns).toBe(1);
    expect(core.seatOfUid('B')!.stack).toBe(3000);
    core.end();
    expect(core.over).toBe(true);
    expect(core.requestAddOn('A')).toBe(false);
  });
});
