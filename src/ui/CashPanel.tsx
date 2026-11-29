import { euros, paidBy, settle } from '../online/money';
import type { OnlineSnapshot } from '../online/runtime';

/** La caisse d'une table entre amis : qui a payé quoi, gains, et qui rembourse qui. */
export function CashPanel({ snap, onAddOn, onEnd, onClose, final }: { snap: OnlineSnapshot; onAddOn: () => void; onEnd?: () => void; onClose: () => void; final?: boolean }) {
  const m = snap.money;
  if (!m) return null;
  const tourney = snap.opts.mode === 'tournament';
  const chips: Record<string, number> = {};
  const elim: Record<string, number> = {};
  for (const s of snap.seats) if (s.uid && s.kind !== 'bot') chips[s.uid] = s.stack;
  for (const e of snap.eliminated) {
    const seat = snap.seats.find((s) => s.id === e.id);
    if (seat?.uid) elim[seat.uid] = e.place;
  }
  const { rows, pool, transfers } = settle(snap.ledger, m, tourney ? 'tournament' : 'cash', chips, elim);
  const over = final || snap.status === 'over';
  const mine = snap.ledger[snap.myUid];
  const out = snap.eliminated.some((e) => e.id === 'hero');
  const addOn = m.addOn;
  return (
    <div className="end-overlay" role="dialog" aria-label="Caisse">
      <div className="end-card cash-card">
        <h2>{over ? 'Résultats' : 'Caisse'}</h2>
        <p className="end-sub">
          Caisse : <b>{euros(pool)}</b> · entrée {euros(m.buyIn)}
          {addOn && (
            <>
              {' '}
              · add-on {euros(addOn.price)} pour {addOn.chips} jetons{tourney ? ` (jusqu’au niveau ${addOn.untilLevel})` : ''}
            </>
          )}
          <br />
          <small>
            {tourney
              ? over
                ? 'Gains selon le classement entre amis.'
                : 'Si le tournoi s’arrêtait maintenant (classement entre amis, les bots ne touchent rien).'
              : over
                ? 'La caisse est partagée selon les jetons de chacun à la fin.'
                : 'Si on arrêtait maintenant : la caisse partagée selon les jetons de chacun.'}
          </small>
        </p>
        <table className="cash-table">
          <thead>
            <tr>
              {tourney && <th>Place</th>}
              <th>Joueur</th>
              <th>Payé</th>
              {!tourney && <th>Jetons</th>}
              <th>Touche</th>
              <th>Bilan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.uid} className={r.uid === snap.myUid ? 'me' : ''}>
                {tourney && <td>{r.place}</td>}
                <td>
                  {r.name}
                  <small>
                    {' '}
                    {snap.ledger[r.uid].buyIns > 1 ? `${snap.ledger[r.uid].buyIns} entrées` : ''}
                    {snap.ledger[r.uid].addOns ? ` ${snap.ledger[r.uid].addOns} add-on${snap.ledger[r.uid].addOns > 1 ? 's' : ''}` : ''}
                  </small>
                </td>
                <td>{euros(paidBy(snap.ledger[r.uid], m))}</td>
                {!tourney && <td>{r.chips}</td>}
                <td>{euros(r.gets)}</td>
                <td className={r.net > 0 ? 'pos' : r.net < 0 ? 'neg' : ''}>{r.net > 0 ? '+' : ''}{euros(r.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {transfers.length > 0 && (
          <div className="transfers">
            <b>{over ? 'Pour régler' : 'À régler si on arrêtait'}</b>
            <ul>
              {transfers.map((t, i) => (
                <li key={i}>
                  {t.from} donne <b>{euros(t.amount)}</b> à {t.to}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="end-actions">
          {!over && addOn && mine && !out && (
            snap.addOnPending ? (
              <button disabled>Add-on demandé : jetons ajoutés à la prochaine main</button>
            ) : snap.addOnOpen ? (
              <button className="primary" onClick={onAddOn}>
                Prendre un add-on · +{addOn.chips} jetons pour {euros(addOn.price)}
              </button>
            ) : (
              <button disabled>Add-on fermé</button>
            )
          )}
          {!over && onEnd && (
            <button
              onClick={() => {
                if (window.confirm('Terminer la partie pour tout le monde et figer les gains ?')) onEnd();
              }}
            >
              Terminer la partie
            </button>
          )}
          <button className="ghost" onClick={onClose}>{over ? 'Menu' : 'Fermer'}</button>
        </div>
      </div>
    </div>
  );
}
