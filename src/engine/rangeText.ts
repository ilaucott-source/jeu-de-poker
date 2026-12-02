/* ---------- Ranges à la PokerStove : combinaisons, syntaxe « JJ+, AQs+ », top X % ----------
 * Une range est un ensemble de combinaisons précises (« AhKh »), au plus 1 326.
 * Une carte est un entier 0..51 : rang (0 = 2 … 12 = As) × 4 + couleur (c, d, h, s).
 */
import { RAISE_RANKING } from './handRanking';

export const RANK_CHARS = '23456789TJQKA';
export const SUIT_CHARS = 'cdhs';

export const cardInt = (c: string) => RANK_CHARS.indexOf(c[0]) * 4 + SUIT_CHARS.indexOf(c[1]);
export const cardStr = (i: number) => RANK_CHARS[i >> 2] + SUIT_CHARS[i & 3];

/** Clé d'une combinaison : la plus haute carte d'abord (« AhKh », « Ts9s »). */
export function comboKey(a: number, b: number): string {
  return a > b ? cardStr(a) + cardStr(b) : cardStr(b) + cardStr(a);
}
export const comboCards = (key: string): [number, number] => [cardInt(key.slice(0, 2)), cardInt(key.slice(2, 4))];

/** Classe d'une combinaison : « AKs », « AKo », « 77 ». */
export function classOf(key: string): string {
  const [a, b] = comboCards(key);
  const ra = RANK_CHARS[a >> 2];
  const rb = RANK_CHARS[b >> 2];
  if (ra === rb) return ra + rb;
  return ra + rb + ((a & 3) === (b & 3) ? 's' : 'o');
}

/** Toutes les combinaisons d'une classe (6 pour une paire, 4 assorties, 12 dépareillées). */
export function classCombos(name: string): string[] {
  const hi = RANK_CHARS.indexOf(name[0]);
  const lo = RANK_CHARS.indexOf(name[1]);
  const out: string[] = [];
  for (let s1 = 3; s1 >= 0; s1--)
    for (let s2 = 3; s2 >= 0; s2--) {
      if (hi === lo && s1 <= s2) continue;
      if (name[2] === 's' && s1 !== s2) continue;
      if (name[2] === 'o' && s1 === s2) continue;
      out.push(comboKey(hi * 4 + s1, lo * 4 + s2));
    }
  return out;
}

export const ALL_CLASSES: readonly string[] = RAISE_RANKING;
export const ALL_COMBOS: readonly string[] = ALL_CLASSES.flatMap(classCombos);

/** Les meilleures mains jusqu'à environ x (0..1) des 1 326 combinaisons. */
export function topRange(x: number): Set<string> {
  const out = new Set<string>();
  const target = Math.round(x * 1326);
  for (const n of ALL_CLASSES) {
    if (out.size >= target) break;
    for (const k of classCombos(n)) out.add(k);
  }
  return out;
}

/* ---------- Lecture du texte ---------- */

const R = (ch: string) => RANK_CHARS.indexOf(ch);

function classesOfToken(tok: string): string[] | null {
  // paires : 77, 77+, 22-55
  let m = /^([2-9TJQKA])\1(\+)?$/.exec(tok);
  if (m) {
    const r = R(m[1]);
    const out: string[] = [];
    for (let x = r; x <= (m[2] ? 12 : r); x++) out.push(RANK_CHARS[x] + RANK_CHARS[x]);
    return out;
  }
  m = /^([2-9TJQKA])\1-([2-9TJQKA])\2$/.exec(tok);
  if (m) {
    const [a, b] = [R(m[1]), R(m[2])].sort((x, y) => x - y);
    const out: string[] = [];
    for (let x = a; x <= b; x++) out.push(RANK_CHARS[x] + RANK_CHARS[x]);
    return out;
  }
  // mains non paires : AK, AKs, AKo, AQs+, A2s-A5s
  m = /^([2-9TJQKA])([2-9TJQKA])([so])?(\+)?$/.exec(tok);
  if (m && m[1] !== m[2]) {
    let hi = R(m[1]);
    let lo = R(m[2]);
    if (lo > hi) [hi, lo] = [lo, hi];
    const kinds = m[3] ? [m[3]] : ['s', 'o'];
    const out: string[] = [];
    for (let k = lo; k <= (m[4] ? hi - 1 : lo); k++) for (const t of kinds) out.push(RANK_CHARS[hi] + RANK_CHARS[k] + t);
    return out;
  }
  m = /^([2-9TJQKA])([2-9TJQKA])([so])?-([2-9TJQKA])([2-9TJQKA])([so])?$/.exec(tok);
  if (m && m[1] === m[4] && m[3] === m[6]) {
    const hi = R(m[1]);
    const [a, b] = [R(m[2]), R(m[5])].sort((x, y) => x - y);
    if (b >= hi) return null;
    const kinds = m[3] ? [m[3]] : ['s', 'o'];
    const out: string[] = [];
    for (let k = a; k <= b; k++) for (const t of kinds) out.push(RANK_CHARS[hi] + RANK_CHARS[k] + t);
    return out;
  }
  return null;
}

/** Normalise un morceau de texte : « 10 » → T, rangs en majuscules, couleurs et s/o en minuscules. */
function normalize(tok: string): string {
  return tok
    .replace(/10/g, 'T')
    .replace(/[♠]/g, 's').replace(/[♥]/g, 'h').replace(/[♦]/g, 'd').replace(/[♣]/g, 'c')
    .replace(/[a-z0-9]/gi, (ch) => (/[2-9tjqka]/i.test(ch) ? ch.toUpperCase() : ch))
    .replace(/([2-9TJQKA])([SOCDH])/g, (_, a: string, b: string) => a + b.toLowerCase());
}

export interface ParsedRange {
  combos: Set<string>;
  /** morceaux de texte non compris */
  errors: string[];
}

/** Lit une range : « JJ+, AQs+, KQo, A5s-A2s, AhKh, 15% », « aléatoire ». */
export function parseRange(text: string): ParsedRange {
  const combos = new Set<string>();
  const errors: string[] = [];
  const toks = text.split(/[\s,;]+/).filter(Boolean);
  for (const raw of toks) {
    const low = raw.toLowerCase();
    if (['random', 'any', 'aléatoire', 'aleatoire', 'toutes', 'tout'].includes(low)) {
      for (const k of ALL_COMBOS) combos.add(k);
      continue;
    }
    const pm = /^(\d+(?:[.,]\d+)?)%$/.exec(low);
    if (pm) {
      for (const k of topRange(Math.min(100, parseFloat(pm[1].replace(',', '.'))) / 100)) combos.add(k);
      continue;
    }
    const tok = normalize(raw);
    const cm = /^([2-9TJQKA])([cdhs])([2-9TJQKA])([cdhs])$/.exec(tok);
    if (cm) {
      const a = cardInt(cm[1] + cm[2]);
      const b = cardInt(cm[3] + cm[4]);
      if (a !== b) {
        combos.add(comboKey(a, b));
        continue;
      }
    }
    const cls = classesOfToken(tok);
    if (cls) for (const n of cls) for (const k of classCombos(n)) combos.add(k);
    else errors.push(raw);
  }
  return { combos, errors };
}

/* ---------- Écriture compacte ---------- */

/** Écrit une range de façon compacte, comme PokerStove : « QQ+, AJs+, KQs, A5s-A2s, AKo ». */
export function formatRange(combos: Set<string>): string {
  if (combos.size === 0) return '';
  if (combos.size === 1326) return 'aléatoire';
  const full = new Set<string>();
  const loose: string[] = [];
  for (const n of ALL_CLASSES) {
    const cs = classCombos(n);
    const have = cs.filter((k) => combos.has(k));
    if (have.length === cs.length) full.add(n);
    else loose.push(...have);
  }
  const parts: string[] = [];
  // paires, de AA à 22
  for (let r = 12; r >= 0; ) {
    if (!full.has(RANK_CHARS[r] + RANK_CHARS[r])) {
      r--;
      continue;
    }
    let lo = r;
    while (lo - 1 >= 0 && full.has(RANK_CHARS[lo - 1] + RANK_CHARS[lo - 1])) lo--;
    const p = (x: number) => RANK_CHARS[x] + RANK_CHARS[x];
    parts.push(lo === r ? p(r) : r === 12 ? `${p(lo)}+` : `${p(r)}-${p(lo)}`);
    r = lo - 1;
  }
  // mains assorties puis dépareillées, par carte haute
  for (const t of ['s', 'o']) {
    for (let hi = 12; hi >= 1; hi--) {
      const H = RANK_CHARS[hi];
      for (let k = hi - 1; k >= 0; ) {
        if (!full.has(H + RANK_CHARS[k] + t)) {
          k--;
          continue;
        }
        let lo = k;
        while (lo - 1 >= 0 && full.has(H + RANK_CHARS[lo - 1] + t)) lo--;
        const n = (x: number) => H + RANK_CHARS[x] + t;
        parts.push(lo === k ? n(k) : k === hi - 1 ? `${n(lo)}+` : `${n(k)}-${n(lo)}`);
        k = lo - 1;
      }
    }
  }
  return [...parts, ...loose].join(', ');
}

/** Combinaisons sélectionnées dans une classe : 0, partiel ou complet. */
export function classFill(combos: Set<string>, name: string): number {
  const cs = classCombos(name);
  let n = 0;
  for (const k of cs) if (combos.has(k)) n++;
  return n / cs.length;
}
