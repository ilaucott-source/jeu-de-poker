import { describe, expect, it } from 'vitest';
import { createRng, fullDeck } from './cards';
import { applyAction, startHand, type HandConfig, type SeatInput } from './holdem';
import { BOT_STYLES, styledBot } from './bots';
import { analyzeHand, replay, scriptActions } from './analysis';

describe('historique et analyse', () => {
  it('rejoue une main à l’identique et analyse les décisions du joueur', () => {
    const rng = createRng(9);
    let analysed = 0;
    for (let h = 0; h < 25; h++) {
      const seats: SeatInput[] = BOT_STYLES.slice(0, 6).map((b, i) => ({ id: i === 0 ? 'hero' : `b${i}`, name: b.name, stack: 200 }));
      const config: HandConfig = { structure: 'NL', smallBlind: 1, bigBlind: 2, buttonIndex: h % 6, seed: 1000 + h };
      let st = startHand(seats, config);
      while (st.toAct !== null) st = applyAction(st, styledBot(st, BOT_STYLES[st.toAct], rng));
      const script = { seats, config, actions: scriptActions(st) };
      const all = replay(script);
      const again = all[all.length - 1];
      expect(again.board).toEqual(st.board);
      expect(again.players.map((p) => p.stack)).toEqual(st.players.map((p) => p.stack));
      const d = analyzeHand(script, 'hero', 150);
      const heroActs = st.log.filter((a) => a.playerId === 'hero' && a.type !== 'post').length;
      expect(d.length).toBeLessThanOrEqual(heroActs);
      analysed += d.length;
      for (const x of d) expect(x.title.length).toBeGreaterThan(5);
    }
    expect(analysed).toBeGreaterThan(10);
  }, 60000);
});

describe('analyse face à un tapis', () => {
  it('relancer AA face à un tapis (joueur encore derrière) est jugé bon, pas « ambitieux »', () => {
    const seats: SeatInput[] = [
      { id: 'btn', name: 'Le Mystère', stack: 1000 },
      { id: 'sb', name: 'La Calculatrice', stack: 2000 },
      { id: 'hero', name: 'Toi', stack: 2000 },
      { id: 'utg', name: 'La Pro', stack: 2000 },
    ];
    const deck = fullDeck().filter((c) => c !== 'As' && c !== 'Ah');
    deck.splice(1, 0, 'As');
    deck.splice(5, 0, 'Ah');
    const config: HandConfig = { structure: 'NL', smallBlind: 10, bigBlind: 20, buttonIndex: 0, seed: 7, deck };
    let st = startHand(seats, config);
    expect(st.players[2].holeCards).toEqual(['As', 'Ah']);
    st = applyAction(st, { type: 'raise', to: 60 }); // La Pro
    st = applyAction(st, { type: 'raise', to: 1000 }); // Le Mystère à tapis
    st = applyAction(st, { type: 'fold' }); // petite blind
    st = applyAction(st, { type: 'raise', to: 2000 }); // Toi : relance à tapis
    while (st.toAct !== null) st = applyAction(st, { type: 'fold' });
    const d = analyzeHand({ seats, config, actions: scriptActions(st) }, 'hero', 100);
    expect(d[0].grade).toBe('good');
    expect(d[0].tag).toBeUndefined();
    expect(d[0].title).toContain('AA');
  });
});
