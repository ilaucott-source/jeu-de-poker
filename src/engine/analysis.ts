import type { Card } from './cards';
import { applyAction, legalActions, potTotal, startHand, type HandConfig, type HandState, type PlayerAction, type SeatInput, type Street } from './holdem';
import { startingHandName } from './odds';
import { adviceFr, estimateRanges, topPercent, positionOf, POSITION_FR, preflopChart, type Advice } from './ranges';
import { callPrice, stageOf, stageTag } from './tourney';
import { betEV, impliedOdds, passiveEV, type BetEV } from './foldEquity';
import { omahaLabel, omahaTop } from './omaha';
import { omahaPreflopChart } from './omahaAdvice';
import { equityFor, madeHandFr, outsFor, variantOf } from './variant';
import { draw27PreChart, drawsLeft, equity27For, opponents27 } from './draw27';
import { describe27, drawText, planDraw, top27 } from './lowball';

/** 2-7 : comment nommer une main avant le tirage (« 8-6-5-3-2 servie », « tirage à 1 carte vers 7-5-3-2 »). */
function label27(hole: Card[]): string {
  const d = planDraw(hole, 3);
  if (!d.length) return `${describe27(hole).replace(/^Main à \S+ : /, '')} servie`;
  const kept = hole.filter((_, i) => !d.includes(i)).map((c) => c[0]).sort((a, b) => '23456789TJQKA'.indexOf(b) - '23456789TJQKA'.indexOf(a)).map((r) => (r === 'T' ? '10' : r));
  return `tirage à ${d.length} carte${d.length > 1 ? 's' : ''}${kept.length ? ` vers ${kept.join('-')}` : ''}`;
}

/** De quoi rejouer une main à l'identique : sièges, réglages (avec la graine du paquet) et actions. */
export interface HandScript {
  seats: SeatInput[];
  config: HandConfig;
  actions: PlayerAction[];
}

/** À augmenter quand l'analyse change : les anciennes mains sont réanalysées à l'ouverture. */
export const ANALYSIS_VERSION = 6;

export type Grade = 'good' | 'ok' | 'mistake';

export interface Decision {
  street: Street;
  /** action jouée, en français */
  played: string;
  grade: Grade;
  /** type d'erreur, pour les regrouper dans les statistiques */
  tag?: string;
  /** index de l'action dans la main */
  at?: number;
  title: string;
  detail: string;
  equity?: number;
  need?: number;
  /** stade du tournoi au moment de la décision */
  stage?: string;
}

/** Actions d'une main terminée, dans l'ordre (hors blinds et antes). */
export function scriptActions(hand: HandState): PlayerAction[] {
  return hand.log
    .filter((a) => a.type !== 'post')
    .map((a): PlayerAction =>
      a.type === 'bet' || a.type === 'raise' ? { type: a.type, to: a.amount } : a.type === 'draw' ? { type: 'draw', discard: a.discard ?? [] } : { type: a.type as 'fold' | 'check' | 'call' },
    );
}

/** Rejoue une main et renvoie l'état avant chaque action (et l'état final en dernier). */
export function replay(script: HandScript): HandState[] {
  let s = startHand(script.seats, script.config);
  const states = [s];
  for (const a of script.actions) {
    if (s.toAct === null) break;
    s = applyAction(s, a);
    states.push(s);
  }
  return states;
}

const pct = (x: number) => `${Math.round(x * 100)} %`;

function playedFr(a: PlayerAction, isBet: boolean): string {
  switch (a.type) {
    case 'fold':
      return 'Couché';
    case 'check':
      return 'Parole';
    case 'call':
      return 'Suivi';
    case 'draw':
      return a.discard.length ? `Change ${a.discard.length}` : 'Servi';
    default:
      return `${isBet ? 'Mise' : 'Relance'} à ${a.to}`;
  }
}

const kindOf = (a: PlayerAction): Advice | 'check' => (a.type === 'bet' || a.type === 'raise' ? 'raise' : a.type === 'call' ? 'call' : a.type === 'check' ? 'check' : 'fold');

/** Analyse les décisions du joueur sur une main. */
const feText = (b: BetEV) =>
  `On peut estimer qu'ils se couchent environ ${pct(b.foldPct)} du temps (il en faut ${pct(b.feNeed)} pour un bluff pur), et que s'ils paient tu as encore ${pct(b.eqCalled)} de chances.${b.bubbleFactor > 1.05 ? ` En tournoi près de l'argent, les jetons perdus pèsent environ ${b.bubbleFactor.toFixed(1).replace('.', ',')} fois plus que ceux gagnés : ramasser le pot tout de suite vaut cher.` : ''}`;

export function analyzeHand(script: HandScript, heroId: string, iterations = 500): Decision[] {
  const states = replay(script);
  const out: Decision[] = [];
  const step = (st: HandState, k: number) => {
    if (k >= script.actions.length || st.toAct === null) return;
    const me = st.players[st.toAct];
    if (me.id !== heroId) return;
    const a = script.actions[k];
    const hole = me.holeCards as Card[];
    const variant = variantOf(st);
    const omaha = variant === 'omaha';
    const draw27 = variant === 'draw27';

    // 2-7 : le choix des cartes à changer, comparé à la stratégie de base par simulation
    if (a.type === 'draw') {
      const left = drawsLeft(st);
      const rec = planDraw(hole, left);
      const same = rec.length === a.discard.length && rec.every((i) => a.discard.includes(i));
      const played = playedFr(a, false);
      const advice = `Conseil : ${drawText(hole, rec)}.`;
      if (same) {
        out.push({ street: st.street, played, grade: 'good', title: `Bon tirage : ${drawText(hole, a.discard)}.`, detail: `${describe27(hole)}. ${advice}` });
        return;
      }
      const it = Math.max(150, iterations);
      const eMine = equity27For(st, heroId, it, 31 + k, a.discard);
      const eRec = equity27For(st, heroId, it, 31 + k, rec);
      const diff = eRec - eMine;
      const detail = `${describe27(hole)}. Tu as choisi de ${drawText(hole, a.discard)} : environ ${pct(eMine)} de chances de gagner, contre ${pct(eRec)} en suivant le conseil (${drawText(hole, rec)}).`;
      const tag = a.discard.length === 0 ? 'draw-pat' : a.discard.length > rec.length ? 'draw-too-many' : 'draw-keep-high';
      if (diff < 0.03) out.push({ street: st.street, played, grade: 'good', title: 'Tirage défendable.', detail, equity: eMine });
      else if (diff < 0.08) out.push({ street: st.street, played, grade: 'ok', tag, title: 'Un meilleur tirage existait.', detail, equity: eMine });
      else out.push({ street: st.street, played, grade: 'mistake', tag, title: a.discard.length === 0 ? 'Servi avec une main trop faible.' : 'Mauvais choix de cartes à changer.', detail, equity: eMine });
      return;
    }

    const legal = legalActions(st)!;
    const played = playedFr(a, legal.isBet);
    const kind = kindOf(a);
    const name = omaha ? omahaLabel(hole) : draw27 ? label27(hole) : startingHandName(hole);

    if (st.street === 'preflop') {
      const chart = omaha ? omahaPreflopChart(st, st.toAct) : draw27 ? draw27PreChart(st, st.toAct) : preflopChart(st, st.toAct);
      if (!chart) return;
      // face à un tapis (ou quand plus personne ne peut payer une relance), relancer est impossible ou inutile : seul compte payer ou se coucher
      const noRaise = !legal.canBetOrRaise;
      const adv0 = 'adviseTop' in chart ? chart.adviseTop(draw27 ? top27(hole) : omahaTop(hole)) : chart.advise(name);
      const adv: Advice = noRaise && (adv0 === 'raise' || adv0 === 'bluff') ? (adv0 === 'raise' ? 'call' : 'fold') : adv0;
      const pos = POSITION_FR[positionOf(st, st.toAct)];
      const info = stageOf(st);
      const stage = info ? stageTag(info, st, st.toAct) : undefined;
      const fr = (x: Advice) => adviceFr(chart, x).toLowerCase();
      // main tout près du seuil de la range : décision limite, pas une vraie erreur
      const edge = 'edge' in chart && typeof chart.edge === 'number' && !omaha && !draw27 ? chart.edge : null;
      const borderline = edge !== null && Math.abs(topPercent(name) - edge) <= 0.05;
      const good = adv === kind || (adv === 'bluff' && (kind === 'raise' || kind === 'fold')) || (adv === 'call' && kind === 'check') || (adv === 'fold' && kind === 'check');
      // face à un tapis : une main assez forte pour payer l'est aussi pour relancer (isoler les joueurs restants, ou relance de quelques jetons = un call)
      const raiseOk = 'raiseOk' in chart && chart.raiseOk && adv === 'call' && kind === 'raise';
      if (raiseOk) {
        out.push({
          street: 'preflop',
          played,
          grade: 'good',
          title: `${name} : relancer plutôt que payer, bien joué.`,
          detail: `${chart.title} Avec ${name}, tu as largement de quoi payer. Relancer est au moins aussi bon : face à un joueur à tapis, cela ne change rien contre lui, et ceux qui restent doivent payer plus cher ou se coucher, ce qui t'isole avec ta grosse main.`,
          stage,
        });
      } else if (good) {
        out.push({ street: 'preflop', played, grade: 'good', title: `${name} en ${pos} : ${fr(adv)}, bien joué.`, detail: chart.title, stage });
      } else if ((adv === 'raise' && kind === 'call') || (adv === 'call' && kind === 'raise')) {
        out.push({
          street: 'preflop',
          played,
          grade: 'ok',
          tag: adv === 'raise' ? 'pre-passive' : 'pre-ambitious',
          title: adv === 'raise' ? `${name} mérite une relance plutôt qu'un simple call.` : `Relancer avec ${name} est un peu ambitieux ici.`,
          detail: `${chart.title} Conseil : ${fr(adv)}.`,
          stage,
        });
      } else if (kind === 'fold') {
        out.push({ street: 'preflop', played, grade: borderline ? 'ok' : 'mistake', tag: 'pre-tight', title: borderline ? `Décision limite : ${name} est tout juste dans la range (${fr(adv)}), se coucher ne coûte presque rien.` : `Trop serré : avec ${name}, il fallait ${fr(adv)}.`, detail: chart.detail, stage });
      } else {
        out.push({ street: 'preflop', played, grade: borderline ? 'ok' : 'mistake', tag: 'pre-loose', title: borderline ? `Décision limite : ${name} est tout juste hors de la range depuis ${pos}, se coucher était un peu mieux.` : `Trop large : ${name} se couche ici depuis ${pos}.`, detail: chart.detail, stage });
      }
      return;
    }

    // Après le flop : équité contre les mains probables des adversaires
    const ranges = estimateRanges(st, heroId).map((r) => ({ top: r.top, post: r.post }));
    if (!ranges.length) return;
    const info = stageOf(st);
    const e = draw27 ? equity27For(st, heroId, Math.max(150, iterations), 17 + k) : equityFor(variant, hole, st.board, ranges, iterations, 17 + k);
    const fair = 1 / ((draw27 ? opponents27(st, heroId).length : ranges.length) + 1);
    const pot = potTotal(st);
    const draws = !draw27 && st.board.length < 5 ? outsFor(variant, hole, st.board).length : 0;
    const made = draw27 ? describe27(hole) : madeHandFr(variant, hole, st.board);
    const base = `Avec ${made.toLowerCase()}, tu avais environ ${pct(e)} de chances de gagner`;

    if (legal.callAmount > 0) {
      const chipNeed = legal.callAmount / (pot + legal.callAmount);
      let need = chipNeed;
      let icmNote = '';
      const lastBet = [...st.log].reverse().find((x) => x.street === st.street && (x.type === 'bet' || x.type === 'raise'));
      if (info && info.pressure > 0 && lastBet && legal.callAmount >= me.stack * 0.4) {
        const price = callPrice(st, st.toAct, st.players.findIndex((p) => p.id === lastBet.playerId));
        if (price.icm > need + 0.015) icmNote = ` ${info.label} : avec l'ICM il fallait ${pct(price.icm)} et non ${pct(need)}, car perdre ce tapis coûte plus que le doubler ne rapporte.`;
        need = Math.max(need, price.icm);
      }
      // cotes implicites : seulement avec un vrai tirage et assez de jetons derrière pour se faire payer quand il rentre
      const io = draws >= 8 && !icmNote ? impliedOdds(st, e) : null;
      const implied = io?.ok ? Math.max(0, need - e) + 0.01 : 0;
      const ioNote = io && e < need ? (io.ok ? ` Les cotes implicites compensent : quand ton tirage rentre, il te faut gagner encore ${Math.round(io.needed)} jetons, et les tapis le permettent.` : ` Pas de cotes implicites suffisantes : il faudrait gagner encore ${Math.round(io.needed)} jetons quand ton tirage rentre, les tapis restants ne le permettent pas.`) : '';
      // l'alternative agressive : relancer à tapis (ou fort) en semi-bluff, fold equity comprise
      const shove = !draw27 && legal.canBetOrRaise && !icmNote && (draws >= 8 || e >= 0.3) && st.config.structure !== 'FL' ? betEV(st, legal.maxTo, Math.round(iterations * 0.6), 41 + k) : null;
      const shoveGain = shove ? shove.ev - Math.max(0, e * (pot + legal.callAmount) - legal.callAmount) : 0;
      const shoveBetter = shove && shoveGain > pot * 0.12;
      const shoveNote = shove && shoveBetter ? ` Mais un tapis en semi-bluff rapportait : ${feText(shove)}` : '';
      if (kind === 'fold') {
        if (e > need + 0.1) out.push({ street: st.street, played, grade: 'mistake', tag: 'fold-odds', title: 'Couché alors que la cote était bonne.', detail: `${base}, il en fallait ${pct(need)} pour suivre.${icmNote}${shoveNote}`, equity: e, need });
        else if (shoveBetter) out.push({ street: st.street, played, grade: 'ok', tag: 'fe-missed', title: 'Payer ne valait pas le coup, mais relancer à tapis si.', detail: `${base}, il en fallait ${pct(need)} pour suivre.${shoveNote}`, equity: e, need });
        else out.push({ street: st.street, played, grade: 'good', title: 'Bon abandon.', detail: `${base}, il en fallait ${pct(need)}.${icmNote}`, equity: e, need });
      } else if (kind === 'call') {
        if (icmNote && e + implied < need - 0.03 && e + implied >= chipNeed - 0.03)
          out.push({ street: st.street, played, grade: 'mistake', tag: 'icm-call', title: 'Call rentable en jetons, mais trop risqué en tournoi.', detail: `${base}.${icmNote}`, equity: e, need });
        else if (e + implied < need - 0.07) out.push({ street: st.street, played, grade: 'mistake', tag: 'call-no-odds', title: 'Suivi sans la cote.', detail: `${base}, il en fallait ${pct(need)}.${ioNote}${icmNote}${shoveNote}`, equity: e, need });
        else if (e > 0.7 && legal.canBetOrRaise) out.push({ street: st.street, played, grade: 'ok', tag: 'raise-missed', title: 'Main très forte : une relance rapportait sans doute plus.', detail: `${base}.`, equity: e, need });
        else out.push({ street: st.street, played, grade: 'good', title: e < need ? (io?.ok ? 'Suivre se justifiait par les cotes implicites.' : 'Call limite, ça se défend.') : 'Suivre était rentable.', detail: `${base}, il en fallait ${pct(need)}.${e < need ? ioNote : ''}${icmNote}`, equity: e, need });
      } else {
        if (e >= 0.55) out.push({ street: st.street, played, grade: 'good', title: 'Relance de valeur.', detail: `${base}.`, equity: e });
        else pushBluff(st, k, a, e, base, draws, true);
      }
      return;
    }

    if (kind === 'check') {
      if (e > fair + 0.25 && e > 0.6) out.push({ street: st.street, played, grade: 'ok', tag: 'missed-value', title: 'Mise de valeur manquée.', detail: `${base} : en misant, tu te faisais payer par des mains moins fortes.`, equity: e });
      else out.push({ street: st.street, played, grade: 'good', title: 'Parole raisonnable.', detail: `${base}.`, equity: e });
    } else {
      const size = (a as { to: number }).to / Math.max(1, pot);
      if (e >= 0.55) out.push({ street: st.street, played, grade: size < 0.25 && e > 0.75 ? 'ok' : 'good', title: size < 0.25 && e > 0.75 ? 'Bonne mise, mais un peu petite pour une main aussi forte.' : 'Mise de valeur.', detail: `${base}. Mise de ${pct(size)} du pot.`, equity: e });
      else pushBluff(st, k, a, e, base, draws, false);
    }
  };

  /** Mise ou relance sans grosse main : jugée sur son espérance, fold equity comprise. */
  const pushBluff = (st: HandState, k: number, a: PlayerAction, e: number, base: string, draws: number, isRaise: boolean) => {
    const legal = legalActions(st)!;
    const played = playedFr(a, legal.isBet);
    const word = isRaise ? 'Relance' : 'Mise';
    const semi = draws >= 8 ? `semi-bluff avec ${draws} outs` : 'bluff';
    const b = variantOf(st) === 'draw27' ? null : betEV(st, (a as { to: number }).to, Math.round(iterations * 0.6), 53 + k);
    if (!b) {
      out.push({ street: st.street, played, grade: draws >= 8 ? 'good' : 'ok', tag: draws >= 8 ? undefined : 'weak-bet', title: `${word} en ${semi}.`, detail: `${base}.`, equity: e });
      return;
    }
    const pot = potTotal(st);
    const gain = b.ev - passiveEV(st, e);
    const multi = b.opps.length >= 2;
    const detail = `${base}. ${feText(b)}`;
    if (gain >= -pot * 0.03)
      out.push({ street: st.street, played, grade: 'good', title: `${word} rentable grâce à la fold equity (${semi}).`, detail: `${detail} Au total, ça rapportait plus que ${legal.callAmount > 0 ? 'suivre ou se coucher' : 'checker'}.`, equity: e });
    else if (gain >= -pot * 0.15)
      out.push({ street: st.street, played, grade: 'ok', tag: draws >= 8 ? 'semi-thin' : 'weak-bet', title: `${word} en ${semi} un peu juste.`, detail: `${detail} Ça se défend, mais ${legal.callAmount > 0 ? 'suivre ou se coucher' : 'checker'} rapportait un peu plus.`, equity: e });
    else
      out.push({ street: st.street, played, grade: 'mistake', tag: multi ? 'multi-bluff' : 'bad-bluff', title: multi ? 'Bluff contre plusieurs adversaires.' : `${word} en ${semi} trop chère.`, detail: `${detail}${multi ? ' Contre plusieurs joueurs, il est rare que tous se couchent.' : ' Ils ne se couchent pas assez souvent pour ce prix.'}`, equity: e });
  };
  states.forEach((st, k) => {
    const before = out.length;
    step(st, k);
    const info = stageOf(st);
    for (let i = before; i < out.length; i++) {
      out[i].at = k;
      if (info && !out[i].stage && st.toAct !== null) out[i].stage = stageTag(info, st, st.toAct);
    }
  });
  for (const d of out) d.title = d.title.charAt(0).toUpperCase() + d.title.slice(1);
  return out;
}
