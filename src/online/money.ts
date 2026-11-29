import { payouts } from '../game/tournament';

/** Argent réel d'une table entre amis (facultatif) : les jetons restent des jetons, la caisse fait les comptes. */
export interface MoneySettings {
  /** prix d'une entrée (et de chaque recave en cash game), en euros */
  buyIn: number;
  /** add-on : jetons en plus contre un paiement ; en tournoi, possible jusqu'à la fin du niveau indiqué */
  addOn: { price: number; chips: number; untilLevel: number } | null;
}

/** Ce que chaque ami a payé. Indexé par compte (uid). */
export interface LedgerEntry {
  name: string;
  buyIns: number;
  addOns: number;
  /** a quitté la table avec ces jetons (cash game) */
  leftWith?: number;
}
export type Ledger = Record<string, LedgerEntry>;

export const euros = (x: number) => `${(Math.round(x * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(Math.round(x * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 })} €`;

export const paidBy = (e: LedgerEntry, m: MoneySettings) => e.buyIns * m.buyIn + e.addOns * (m.addOn?.price ?? 0);

export interface SettleRow {
  uid: string;
  name: string;
  paid: number;
  gets: number;
  net: number;
  /** tournoi : place parmi les amis */
  place?: number;
  chips: number;
}
export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/**
 * Gains finaux. La caisse (tout ce que les amis ont payé) est redistribuée entre eux :
 * en cash game au prorata de leurs jetons, en tournoi selon le classement entre amis.
 * Les bots ne paient rien et ne touchent rien.
 */
export function settle(
  ledger: Ledger,
  m: MoneySettings,
  mode: 'cash' | 'tournament',
  /** jetons actuels de chaque ami encore assis */
  chips: Record<string, number>,
  /** tournoi : place de chaque ami éliminé (dans le tournoi entier) */
  eliminatedPlace: Record<string, number> = {},
): { rows: SettleRow[]; pool: number; transfers: Transfer[] } {
  const uids = Object.keys(ledger);
  const pool = uids.reduce((s, u) => s + paidBy(ledger[u], m), 0);
  const chipsOf = (u: string) => chips[u] ?? ledger[u].leftWith ?? 0;
  const rows: SettleRow[] = uids.map((u) => ({ uid: u, name: ledger[u].name, paid: paidBy(ledger[u], m), gets: 0, net: 0, chips: chipsOf(u) }));
  if (mode === 'cash') {
    const total = rows.reduce((s, r) => s + r.chips, 0);
    for (const r of rows) r.gets = total > 0 ? (pool * r.chips) / total : pool / rows.length;
  } else {
    // encore en jeu (plus gros tapis d'abord), puis éliminés du dernier au premier sorti
    const order = [...rows].sort((a, b) => {
      const pa = eliminatedPlace[a.uid];
      const pb = eliminatedPlace[b.uid];
      if (pa === undefined && pb === undefined) return b.chips - a.chips;
      if (pa === undefined) return -1;
      if (pb === undefined) return 1;
      return pa - pb;
    });
    const shares = payouts(rows.length);
    order.forEach((r, i) => {
      r.place = i + 1;
      r.gets = (shares[i] ?? 0) * pool;
    });
  }
  // arrondi au centime, en gardant le total exact
  let left = Math.round(pool * 100);
  const byGets = [...rows].sort((a, b) => b.gets - a.gets);
  for (const r of byGets) {
    r.gets = Math.floor(r.gets * 100 + 1e-6);
    left -= r.gets;
  }
  for (let i = 0; left > 0 && byGets.length; i = (i + 1) % byGets.length, left--) byGets[i].gets += 1;
  for (const r of rows) {
    r.gets /= 100;
    r.net = Math.round((r.gets - r.paid) * 100) / 100;
  }
  return { rows: rows.sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || b.net - a.net), pool, transfers: transfersFor(rows) };
}

/** Qui rembourse qui, en un minimum de virements (chacun a avancé sa mise). */
export function transfersFor(rows: { name: string; net: number }[]): Transfer[] {
  const debt = rows.filter((r) => r.net < -0.004).map((r) => ({ name: r.name, v: -r.net })).sort((a, b) => b.v - a.v);
  const cred = rows.filter((r) => r.net > 0.004).map((r) => ({ name: r.name, v: r.net })).sort((a, b) => b.v - a.v);
  const out: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debt.length && j < cred.length) {
    const a = Math.min(debt[i].v, cred[j].v);
    if (a >= 0.005) out.push({ from: debt[i].name, to: cred[j].name, amount: Math.round(a * 100) / 100 });
    debt[i].v -= a;
    cred[j].v -= a;
    if (debt[i].v < 0.005) i++;
    if (cred[j].v < 0.005) j++;
  }
  return out;
}
