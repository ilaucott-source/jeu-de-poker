import { useMemo } from 'react';
import type { Card } from '../engine/cards';
import { omahaFeatures, omahaName, omahaTop } from '../engine/omaha';
import { omahaPreflopChart, type OmahaChart } from '../engine/omahaAdvice';
import { madeHandFr, outsFor, variantOf } from '../engine/variant';
import { legalActions, potTotal, type HandState } from '../engine/holdem';
import { hitChances, potOddsNeeded, startingHandName } from '../engine/odds';
import {
  adviceFr,
  estimateRanges,
  foldEquityNeeded,
  GRID_LABELS,
  gridName,
  positionOf,
  POSITION_FR,
  preflopChart,
  topPercent,
} from '../engine/ranges';
import { callPrice, rankFr, stackInfo, stageOf } from '../engine/tourney';
import { stageTip } from '../engine/tips';
import { betEV, impliedOdds, passiveEV } from '../engine/foldEquity';
import { CardView } from './CardView';
import { useEquity } from './useEquity';
import { isCompactLandscape } from './layout';
import { Draw27Stats } from './Draw27Stats';

const pct = (x: number) => `${Math.round(x * 100)} %`;
const topLabel = (x: number) => (x < 0.01 ? 'top 1 %' : `top ${Math.round(x * 100)} %`);

interface Props {
  hand: HandState;
  heroId: string;
  /** montant de relance choisi dans le panneau de mise (si c'est à toi) */
  raiseTo: number | null;
  onClose: () => void;
}

export function OddsPanel(props: Props) {
  return props.hand.config.variant === 'draw27' ? <Draw27Stats {...props} /> : <HoldemOddsPanel {...props} />;
}

function HoldemOddsPanel({ hand, heroId, raiseTo, onClose }: Props) {
  const heroIndex = hand.players.findIndex((p) => p.id === heroId);
  const hero = hand.players[heroIndex];
  const hole = hero.holeCards;
  const board = hand.board;
  const live = hand.street !== 'complete' && hand.street !== 'showdown';
  const ranges = useMemo(() => (live ? estimateRanges(hand, heroId) : []), [hand, heroId, live]);
  const variant = variantOf(hand);
  const omaha = variant === 'omaha';
  const eq = useEquity(hero.folded ? [] : hole, board, ranges.map((r) => ({ top: r.top, post: r.post })), omaha);

  const name = omaha ? omahaName(hole) : hole.length === 2 ? startingHandName(hole) : '';
  const handTop = omaha ? omahaTop(hole) : topPercent(name);
  const made = board.length >= 3 && !hero.folded ? madeHandFr(variant, hole, board) : null;
  const pos = positionOf(hand, heroIndex);
  const chart = useMemo(() => (hero.folded || omaha ? null : preflopChart(hand, heroIndex)), [hand, heroIndex, hero.folded, omaha]);
  const oChart = useMemo(() => (hero.folded || !omaha ? null : omahaPreflopChart(hand, heroIndex)), [hand, heroIndex, hero.folded, omaha]);
  const outInfo = useMemo(() => {
    if (board.length < 3 || board.length > 4 || hero.folded) return null;
    const o = outsFor(variant, hole, board);
    const byCat = new Map<string, Card[]>();
    for (const x of o) byCat.set(x.makes, [...(byCat.get(x.makes) ?? []), x.card]);
    return { count: o.length, byCat: [...byCat.entries()], chances: hitChances(o.length, board.length, hole.length) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hole.join(''), board.join(''), hero.folded]);

  const myTurn = hand.toAct === heroIndex;
  const legal = myTurn ? legalActions(hand) : null;
  const toCall = Math.max(0, Math.min(hand.currentBet - hero.bet, hero.stack));
  const pot = potTotal(hand);
  const need = potOddsNeeded(toCall, pot);
  const risk = raiseTo && legal?.canBetOrRaise ? raiseTo - hero.bet : 0;
  const feNeed = foldEquityNeeded(risk, pot);
  const fe = useMemo(() => (risk > 0 && raiseTo && !hero.folded ? betEV(hand, raiseTo, 250) : null), [hand, raiseTo, risk, hero.folded]);
  const feGain = fe && eq ? fe.ev - passiveEV(hand, eq.vsRange) : null;
  const drawOuts = useMemo(() => (board.length >= 3 && board.length < 5 && !hero.folded ? outsFor(variant, hole, board).length : 0), [variant, hole.join(''), board.join(''), hero.folded]); // eslint-disable-line react-hooks/exhaustive-deps
  const fair = ranges.length ? 1 / (ranges.length + 1) : 0;
  const heroAdvice = chart && name ? chart.advise(name) : oChart ? oChart.adviseTop(handTop) : null;
  const stage = useMemo(() => stageOf(hand), [hand]);
  const me = stackInfo(hand, heroIndex);
  const lastBet = [...hand.log].reverse().find((a) => a.street === hand.street && (a.type === 'bet' || a.type === 'raise'));
  const price = myTurn && toCall > 0 && lastBet && stage && stage.pressure > 0 && toCall >= hero.stack * 0.4 ? callPrice(hand, heroIndex, hand.players.findIndex((p) => p.id === lastBet.playerId)) : null;
  const needAll = price ? Math.max(need, price.icm) : need;
  const io = myTurn && toCall > 0 && drawOuts >= 8 && !price ? (eq ? impliedOdds(hand, eq.vsRange) : null) : null;

  return (
    <aside className="odds-panel" aria-label="Statistiques de ta main">
      <header>
        <strong>Statistiques</strong>
        <button className="ghost close" onClick={onClose} aria-label="Fermer les statistiques">✕</button>
      </header>

      {hole.length < 2 ? (
        <p className="muted">Les statistiques apparaissent dès que tu reçois tes cartes.</p>
      ) : (
        <>
          <section className="hand-id">
            <div className="hand-name">{name}</div>
            <div>
              <div>{topLabel(handTop)} des mains de départ{omaha ? ' d’Omaha' : ''}</div>
              <div className="muted">
                {POSITION_FR[pos]}
                {made && <> · {made}</>}
              </div>
              {omaha && <div className="muted small">{omahaFeatures(hole).join(' · ')}</div>}
            </div>
          </section>

          {stage && (
            <section className="stage-box">
              <h4>
                {stage.label} · {stage.alive} joueurs, {stage.paid > 1 ? `${stage.paid} payés` : 'le gagnant prend tout'}
              </h4>
              <p className="small">
                Ton tapis : <b>{Math.round(me.bb)} BB</b> · {me.rank === 1 ? 'chip leader' : rankFr(me)} · moyenne {Math.round(stage.avgBB)} BB
              </p>
              {me.coversAll && (
                <p className="small">
                  Tapis effectif : <b>{Math.round(me.effBB)} BB</b> <span className="muted">(tapis du plus gros adversaire encore dans le coup)</span>
                  <span className="muted stage-tip"> : c’est le maximum que tu peux gagner ou perdre sur cette main.</span>
                </p>
              )}
              {stage.pressure > 0 && (
                <p className="small">
                  Pression ICM {stage.pressure >= 1 ? 'maximale' : stage.pressure >= 0.5 ? 'forte' : 'présente'}
                  <span className="muted stage-tip">
                    {me.rank === 1 ? ' · tu couvres tout le monde : c’est toi qui la mets, attaque les tapis moyens' : me.rank === me.alive ? ' · plus petit tapis : pousse dès que ta main le permet' : ' · tapis moyen : évite de payer les tapis des plus gros'}
                  </span>
                </p>
              )}
              <p className="muted small stage-tip">{stageTip(stage)}</p>
            </section>
          )}

          {chart && (
            <section>
              <h4>{chart.title}</h4>
              <p className="muted small">{stage ? chart.detail.split(` ${stage.label} :`)[0] : chart.detail}</p>
              <div className="range-grid" role="img" aria-label="Grille des mains conseillées">
                {GRID_LABELS.map((_, r) =>
                  GRID_LABELS.map((__, c) => {
                    const n = gridName(r, c);
                    return (
                      <i key={n} className={`a-${chart.advise(n)} ${n === name ? 'me' : ''}`} title={`${n} · ${adviceFr(chart, chart.advise(n))}`}>
                        {r === c ? GRID_LABELS[r] : ''}
                      </i>
                    );
                  }),
                )}
              </div>
              <div className="legend">
                {chart.legend.map((l) => (
                  <span key={l.a}>
                    <i className={`a-${l.a}`} /> {l.label}
                  </span>
                ))}
              </div>
              {heroAdvice && (
                <p className={`verdict a-${heroAdvice}`}>
                  Avec {name} : <b>{adviceFr(chart ?? oChart, heroAdvice)}</b>
                </p>
              )}
            </section>
          )}

          {oChart && (
            <section>
              <h4>{oChart.title}</h4>
              <p className="muted small">{stage ? oChart.detail.split(` ${stage.label} :`)[0] : oChart.detail}</p>
              <TopScale chart={oChart} t={handTop} />
              <div className="legend">
                {oChart.legend.map((l) => (
                  <span key={l.a}>
                    <i className={`a-${l.a}`} /> {l.label}
                  </span>
                ))}
              </div>
              {heroAdvice && (
                <p className={`verdict a-${heroAdvice}`}>
                  Avec {name} : <b>{adviceFr(chart ?? oChart, heroAdvice)}</b>
                </p>
              )}
            </section>
          )}

          {hero.folded ? (
            <p className="muted">Tu t'es couché sur cette main.</p>
          ) : (
            ranges.length > 0 && (
              <section>
                <h4>Chances de gagner contre</h4>
                <Meter label="leurs mains probables" value={eq?.vsRange} fair={fair} strong />
                <Meter label="des mains au hasard" value={eq?.random} fair={fair} />
                <details className="ranges" open={!isCompactLandscape()}>
                  <summary>Ce qu'on prête à chacun</summary>
                  <ul>
                    {ranges.map((r) => (
                      <li key={r.id}>
                        <b>{r.name}</b> · {r.top < 1 ? topLabel(r.top) : 'toutes mains'} <span>· {r.why}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </section>
            )
          )}

          {!hero.folded && myTurn && toCall > 0 && (
            <section>
              <h4>Pour suivre {toCall}</h4>
              <p>
                Il te faut <b>{pct(needAll)}</b> de chances de gagner
                {price && price.icm > need + 0.015 ? <> (ICM : {pct(need)} en jetons, mais perdre ton tapis coûte plus que le doubler ne rapporte)</> : null}.{' '}
                {eq &&
                  (eq.vsRange >= needAll ? (
                    <span className="good">Tu as {pct(eq.vsRange)} : suivre est rentable.</span>
                  ) : (
                    <span className="bad">
                      Tu as {pct(eq.vsRange)} : pas assez.
                      {io && (io.ok ? ` Mais avec ton tirage, les cotes implicites sauvent le call : il faut gagner encore ${Math.round(io.needed)} jetons quand il rentre, les tapis le permettent.` : ` Même avec ton tirage : il faudrait gagner encore ${Math.round(io.needed)} jetons quand il rentre, les tapis restants ne suffisent pas.`)}
                    </span>
                  ))}
              </p>
            </section>
          )}

          {!hero.folded && risk > 0 && (
            <section>
              <h4>{legal?.isBet ? 'Pour miser' : 'Pour relancer à'} {raiseTo}</h4>
              <p>
                En bluff pur, ça rapporte si les adversaires se couchent plus de <b>{pct(feNeed)}</b> du temps.
                {fe ? (
                  <>
                    {' '}
                    On estime qu'ils se couchent environ <b>{pct(fe.foldPct)}</b> du temps, et que s'ils paient tu as encore <b>{pct(fe.eqCalled)}</b> de chances.{' '}
                    {feGain !== null &&
                      (feGain >= -pot * 0.03 ? (
                        <span className="good">Avec la fold equity, cette {legal?.isBet ? 'mise' : 'relance'} est rentable{feGain > pot * 0.05 ? ` (≈ +${Math.round(feGain)} jetons par rapport à ${toCall > 0 ? 'suivre ou te coucher' : 'checker'})` : ''}.</span>
                      ) : (
                        <span className="bad">Même avec la fold equity, {toCall > 0 ? 'suivre ou te coucher' : 'checker'} rapporte plus.</span>
                      ))}
                  </>
                ) : (
                  eq && (
                    <>
                      {' '}
                      S'ils paient, tu gardes environ <b>{pct(eq.vsRange)}</b> de chances (un peu moins en réalité : ceux qui paient ont souvent de bonnes mains).
                    </>
                  )
                )}
              </p>
            </section>
          )}

          {outInfo && (
            <section>
              <h4>
                Outs pour t'améliorer : {outInfo.count}
              </h4>
              {outInfo.byCat.map(([cat, cards]) => (
                <div key={cat} className="out-line">
                  <span>
                    {cat} ×{cards.length}
                  </span>
                  <span className="mini-cards">
                    {cards.slice(0, 9).map((c) => (
                      <CardView key={c} card={c} size="sm" />
                    ))}
                  </span>
                </div>
              ))}
              {outInfo.count > 0 && (
                <p className="muted small">
                  Prochaine carte : {pct(outInfo.chances.next)}
                  {board.length === 3 && <> · jusqu'à la river : {pct(outInfo.chances.byRiver)}</>}
                </p>
              )}
            </section>
          )}
        </>
      )}
    </aside>
  );
}

/** Échelle des mains d'Omaha, de la meilleure (à gauche) à la pire, colorée selon le conseil, avec ta main repérée. */
export function TopScale({ chart, t }: { chart: OmahaChart; t: number }) {
  const segs: { a: string; from: number; to: number }[] = [];
  for (let k = 0; k < 100; k++) {
    const a = chart.adviseTop((k + 0.5) / 100);
    const last = segs[segs.length - 1];
    if (last && last.a === a) last.to = k + 1;
    else segs.push({ a, from: k, to: k + 1 });
  }
  return (
    <div className="top-scale" role="img" aria-label={`Ta main : top ${Math.round(t * 100)} %`}>
      {segs.map((s) => <i key={s.from} className={`a-${s.a}`} style={{ left: `${s.from}%`, width: `${s.to - s.from}%` }} />)}
      <em style={{ left: `${Math.min(99, t * 100)}%` }} />
      <span className="ends"><small>meilleures mains</small><small>pires mains</small></span>
    </div>
  );
}

export function Meter({ label, value, fair, strong }: { label: string; value: number | undefined; fair: number; strong?: boolean }) {
  return (
    <div className={`meter ${strong ? 'strong' : ''}`}>
      <div className="meter-head">
        <span>{label}</span>
        <b className={value === undefined ? 'muted' : value >= fair ? 'good' : 'bad'}>{value === undefined ? '…' : pct(value)}</b>
      </div>
      <div className="bar">
        <i style={{ width: `${(value ?? 0) * 100}%` }} />
        <em style={{ left: `${fair * 100}%` }} title="Part équitable" />
      </div>
    </div>
  );
}
