import { describe, expect, it } from 'vitest';
import { createRng } from './cards';
import { applyAction, startHand, stacksAfter, type BettingStructure, type SeatInput } from './holdem';
import { BOT_STYLES, pickBots, styledBot, styleFor } from './bots';

function run(structure: BettingStructure, hands: number, seed: number) {
  const rng = createRng(seed);
  const styles = BOT_STYLES.slice(0, 6);
  let seats: SeatInput[] = styles.map((s, i) => ({ id: `b${i}`, name: s.name, stack: 200 }));
  const vpip: Record<string, number> = {};
  for (let h = 0; h < hands; h++) {
    seats = seats.map((x) => (x.stack < 20 ? { ...x, stack: 200 } : x));
    let st = startHand(seats, { structure, smallBlind: 1, bigBlind: 2, buttonIndex: h % 6, seed: seed + h });
    let guard = 0;
    while (st.toAct !== null && guard++ < 500) {
      const p = st.players[st.toAct];
      const a = styledBot(st, styles.find((s) => s.name === p.name)!, rng);
      if (st.street === 'preflop' && (a.type === 'call' || a.type === 'raise')) vpip[p.name] = (vpip[p.name] ?? 0) + 1;
      st = applyAction(st, a);
    }
    expect(st.street).toBe('complete');
    const before = seats.reduce((a, x) => a + x.stack, 0);
    seats = stacksAfter(st);
    expect(seats.reduce((a, x) => a + x.stack, 0)).toBe(before);
  }
  return vpip;
}

describe('bots à personnalité', () => {
  it('jouent des centaines de mains sans erreur, dans les trois structures', () => {
    const v = run('NL', 150, 1);
    run('PL', 50, 2);
    run('FL', 50, 3);
    expect(v['Le Débutant']).toBeGreaterThan(v['La Prudente'] * 2);
  }, 60000);
  it('choisit les adversaires selon le niveau', () => {
    // sur beaucoup de tirages : surtout le niveau demandé, des places et des tables qui changent
    const levels: Record<string, number> = {};
    const firsts = new Set<string>();
    let dup = 0;
    for (let s = 1; s <= 400; s++) {
      const bots = pickBots('expert', 5, s);
      expect(bots).toHaveLength(5);
      expect(new Set(bots.map((b) => b.name)).size).toBe(5); // noms toujours distincts
      bots.forEach((b) => (levels[b.level] = (levels[b.level] ?? 0) + 1));
      firsts.add(bots[0].name);
      if (bots.some((b) => / \d$/.test(b.name))) dup++;
    }
    expect(levels.expert).toBeGreaterThan(levels.difficile);
    expect(levels.difficile).toBeGreaterThan(levels.facile ?? 0);
    expect(firsts.size).toBeGreaterThan(3);
    expect(dup).toBeGreaterThan(40);
    expect(dup).toBeLessThan(360);
    expect(styleFor('Le Requin 2')?.name).toBe('Le Requin');
    expect(pickBots('mix', 9, 42)).toHaveLength(9);
  });
});
