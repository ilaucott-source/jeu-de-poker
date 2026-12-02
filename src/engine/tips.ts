import type { Stage, StageInfo } from './tourney';

/**
 * Conseils de jeu, rassemblés à partir de sources spécialisées (voir SOURCES).
 * Probabilités et logique de tournoi d'abord.
 */

export interface Source {
  name: string;
  url: string;
}

export const SOURCES: Record<string, Source> = {
  harrington: { name: 'Dan Harrington, « Harrington on Hold’em » (zones de M) via PokerListings', url: 'https://www.pokerlistings.com/poker-strategies/tournament-nl-holdem/tournament-nolimit-holdem-harringtons-zone-system' },
  nash: { name: 'PokerStrategy : ranges de Nash pour le tapis ou se coucher', url: 'https://www.pokerstrategy.com/strategy/sit-and-go/1779/' },
  icmTips: { name: 'GTO Wizard / PokerNews : 5 conseils ICM', url: 'https://www.pokernews.com/strategy/crush-poker-tournaments-this-year-with-these-5-icm-tips-46532.htm' },
  bubbleSteal: { name: 'Andrew Brokos (GTO Wizard) : voler les blinds à la bulle avec un tapis court', url: 'https://www.pokernews.com/strategy/how-to-steal-on-the-bubble-with-a-short-stack-gto-wizard-49314.htm' },
  bubbleFactor: { name: 'PokerSkill : le « bubble factor »', url: 'https://www.pokerskill.com/poker-glossary/bubble-factor/' },
  rdjFin: { name: 'Rue des Joueurs : stratégie de fin de tournoi', url: 'https://www.ruedesjoueurs.com/poker/apprendre/strategie/generale/1247-strategie-fin-tournois-poker.html' },
  rdjDebut: { name: 'Rue des Joueurs : stratégie de début de tournoi', url: 'https://www.ruedesjoueurs.com/poker/apprendre/strategie/generale/1137-strategie-debut-tournois-poker.html' },
  pnEarly: { name: 'PokerNews : 10 conseils pour les premiers niveaux', url: 'https://www.pokernews.com/strategy/10-multi-table-tournament-tips-how-play-early-levels-25930.htm' },
  pnMiddle: { name: 'Carlos Welch (PokerNews) : le milieu de Sit & Go', url: 'https://www.pokernews.com/strategy/10-tips-for-sit-go-success-middle-stage-strategy-27825.htm' },
  equityGuide: { name: 'PokerListings : situations d’équité classiques', url: 'https://www.pokerlistings.com/beginners-equity-guide-to-standard-situations-in-no-limit-holdem' },
  potOdds: { name: 'Wikipédia : cote du pot (pot odds)', url: 'https://en.wikipedia.org/wiki/Pot_odds' },
  negreanu: { name: 'Daniel Negreanu (MasterClass) : début et milieu de tournoi', url: 'https://www.masterclass.com/classes/daniel-negreanu-teaches-poker/chapters/tournament-strategy-early-and-middle-stages' },
  upswingPlo: { name: 'Upswing Poker : les 3 critères des mains de départ en PLO', url: 'https://upswingpoker.com/pot-limit-omaha-starting-hands-plo-preflop-strategy/' },
  plTop30: { name: 'PokerListings : meilleures mains de départ en Pot Limit Omaha', url: 'https://www.pokerlistings.com/poker-strategies/omaha/potlimit-omaha-starting-hands' },
  wiki27: { name: 'Wikipédia : Lowball (2-7 / Deuce to Seven)', url: 'https://en.wikipedia.org/wiki/Lowball_(poker)' },
  pn27: { name: 'PokerNews : règles et conseils du 2-7 Triple Draw', url: 'https://www.pokernews.com/poker-rules/deuce7triple-draw.htm' },
  tpt27: { name: 'Forum TwoPlusTwo : quelles mains jouer avant le tirage en 2-7 Triple Draw', url: 'https://forumserver.twoplustwo.com/21/other-poker-games/preflop-2-7tdl-hand-chart-1321373/' },
  solvedHand: { name: 'Solved Hand : formules du poker (cote, EV, fold equity, MDF, SPR, ICM)', url: 'https://www.solvedhand.com/maths' },
  vipFoldEquity: { name: 'VIP Grinders : fold equity et semi-bluff, formule et exemples', url: 'https://www.vip-grinders.com/poker-strategy/fold-equity/' },
  mdf: { name: 'PokerSkill : fréquence minimale de défense (MDF)', url: 'https://www.pokerskill.com/poker-glossary/minimum-defense-frequency/' },
  setMining: { name: 'PokerNews : jouer les petites paires pour le brelan (set mining)', url: 'https://www.pokernews.com/strategy/set-mining-101-do-you-have-the-right-odds-to-hit-your-set-35667.htm' },
  takeDown: { name: 'Dara O’Kearney (PokerStrategy) : en tournoi, ramasser le pot compte plus', url: 'https://www.pokerstrategy.com/news/content/Why-taking-the-pot-down-is-more-important-in-tournaments_132850/' },
  pushFoldLevelUp: { name: 'PokerLevelUp : tables de Nash tapis ou se coucher, effet des antes', url: 'https://pokerlevelup.com/learn/push-fold-charts' },
  pushFoldJarvis: { name: 'JarvisPoker : fréquences de Nash en tête-à-tête de 2 à 15 BB', url: 'https://jarvispoker.com/push-fold' },
  mit: { name: 'MIT, cours « Poker Theory and Analytics » : tournois', url: 'https://ocw.mit.edu/courses/15-s50-poker-theory-and-analytics-january-iap-2015/46fde8cc2fdf3e4e0453fe3730680a5e_MIT15_S50IAP15_L5_Tournmt.pdf' },
};

/** Conseil court selon le stade du tournoi, affiché dans les Stats et l'analyse. */
export const STAGE_TIPS: Record<Stage, string> = {
  early:
    'Tapis profonds : petites paires et connecteurs assortis se jouent pas cher pour toucher gros (brelan 12 % du temps au flop). Évite de risquer tout ton tapis sans très grosse main, et ne gonfle pas le pot avec AK ou QQ.',
  middle:
    'Les blinds pèsent : vole-les depuis le cut-off, le bouton et la petite blind. Entre 15 et 25 BB, relancer à tapis sur une ouverture (99+, AQ+) est une arme majeure.',
  late:
    'Blinds élevées : sous 12 BB, une relance normale t’engage déjà, joue « tapis ou se coucher ». Pousse avant d’arriver en grosse blind plutôt que d’attendre une main parfaite.',
  'near-bubble':
    'La bulle approche : les tapis moyens doivent resserrer leurs calls de tapis, les gros tapis peuvent attaquer, les petits tapis poussent dès qu’ils ont une main jouable.',
  bubble:
    'Bulle (ICM au maximum) : perdre ton tapis coûte plus que doubler ne rapporte. Pour payer un tapis il faut nettement plus que la cote du pot. Le gros tapis met la pression ; les tapis moyens évitent de se battre entre eux.',
  itm: 'Dans l’argent : chaque élimination fait grimper les gains, l’ICM reste fort. Le plus petit tapis peut attendre que les autres sautent ; les autres attaquent ses blinds.',
  headsup: 'Tête-à-tête : la cote change tout. Joue très large au bouton (plus de la moitié des mains), défends ta grosse blind souvent, et paie les tapis plus large.',
};

export function stageTip(info: StageInfo | null): string {
  return info ? STAGE_TIPS[info.stage] : '';
}

/** Repères de probabilités et de tournoi, pour l'écran Calculateur. */
export interface Tip {
  title: string;
  body: string;
  source: keyof typeof SOURCES;
}

export const TIPS: { group: string; items: Tip[] }[] = [
  {
    group: 'Probabilités de base',
    items: [
      { title: 'Cote du pot', body: 'Pour suivre, compare tes chances au prix : il faut au moins (mise à payer) ÷ (pot + mise à payer). Payer 50 dans un pot de 100 demande 33 % d’équité.', source: 'potOdds' },
      { title: 'Règle du 4 et du 2', body: 'Au flop, outs × 4 ≈ % d’arriver à la rivière ; au turn, outs × 2. Un tirage couleur (9 outs) vaut ≈ 35 % au flop, ≈ 19,6 % au turn. Au-delà de 9 outs la règle exagère : 15 outs font 54 % et non 60 %. Les Stats affichent le calcul exact.', source: 'solvedHand' },
      { title: 'Les faux outs', body: 'Une carte qui double le tableau sans toucher tes cartes donne une « double paire » à tout le monde : ce n’est pas un out. Méfie-toi aussi des outs qui complètent une main plus forte chez l’adversaire (ta couleur quand le tableau est pairé). Les Stats ne comptent pas les premiers.', source: 'solvedHand' },
      { title: 'Paire contre deux cartes hautes', body: 'QQ contre AK : 57 % contre 43 %, le fameux « flip ». Une paire contre une paire plus faible : ≈ 82 %. AK contre AQ (main dominée) : ≈ 73 %.', source: 'equityGuide' },
      { title: 'Le flop', body: 'Une paire en main touche un brelan ou mieux 12 % du temps au flop (1 fois sur 8,5). Deux cartes assorties font la couleur au flop moins de 1 % du temps, un tirage couleur ≈ 11 %.', source: 'equityGuide' },
      { title: 'Brelan contre tirages', body: 'Un brelan au flop gagne ≈ 75 % contre un tirage couleur ou quinte, mais seulement ≈ 58 % contre un gros tirage combiné.', source: 'equityGuide' },
    ],
  },
  {
    group: 'Tapis et zones (M de Harrington)',
    items: [
      { title: 'Compter en grosses blinds', body: 'Ton tapis en BB (ou M = tapis ÷ blinds et antes) décide de ton jeu. Zone verte (M ≥ 20) : tout est possible. Jaune (10-20) : moins de petites paires et connecteurs. Orange (6-10) : relance en premier ou couche-toi. Rouge (< 6) : tapis ou se coucher.', source: 'harrington' },
      { title: 'Tapis effectif', body: 'C’est le plus petit des deux tapis entre toi et le plus gros adversaire encore dans le coup : le maximum que tu peux gagner ou perdre sur la main. Avec 33 BB face à des adversaires qui en ont au plus 10, tu joues comme à 10 BB (tapis ou se coucher), mais sans risquer ta place.', source: 'harrington' },
      { title: 'Tapis ou se coucher', body: 'En tête-à-tête sans ante, la petite blind pousse ≈ 72 % des mains à 5 BB, 58 % à 10 BB, 46 % à 15 BB, 40 % à 20 BB ; la grosse blind paie ≈ 63 %, 38 %, 29 % et 22 %. Avec des antes, c’est plus large (≈ 71 % à pousser à 10 BB). Plus tu parles tôt à une grande table, plus c’est serré.', source: 'pushFoldJarvis' },
      { title: 'Pousser plus large que payer', body: 'Celui qui pousse gagne aussi quand l’autre se couche (fold equity) ; celui qui paie ne gagne qu’à l’abattage. D’où l’écart : à 10 BB, 58 % des mains à pousser mais 38 % à payer.', source: 'pushFoldLevelUp' },
      { title: 'Relancer à tapis sur une ouverture', body: 'Entre 15 et 20 BB, pousser sur une relance d’ouverture avec 99+ et AQ+ (77+, AJ+, KQs contre un voleur) gagne souvent les blinds et la relance sans voir le flop.', source: 'pnMiddle' },
    ],
  },
  {
    group: 'Fold equity et cotes',
    items: [
      { title: 'Bluff pur', body: 'Un bluff rapporte si l’adversaire se couche plus souvent que mise ÷ (pot + mise) : 33 % pour une demi-mise du pot, 43 % pour trois quarts, 50 % pour le pot.', source: 'solvedHand' },
      { title: 'Semi-bluff', body: 'EV = couchers × pot + payés × (équité × pot final − mise). Avec un tirage, tu gagnes quand ils se couchent ET quand tu touches : une mise de trois quarts du pot qui demandait 43 % de couchers n’en demande plus que 20 % avec 20 % d’équité.', source: 'vipFoldEquity' },
      { title: 'Combien se couchent ?', body: 'Face à une mise, on défend environ pot ÷ (pot + mise) de sa range (MDF) : ≈ 67 % contre une demi-mise du pot, ≈ 50 % contre le pot. Les joueurs prudents se couchent plus, les « payeurs » moins, et presque personne ne se couche après avoir lui-même misé fort. Les Stats estiment ces couchers pour chaque mise.', source: 'mdf' },
      { title: 'Plusieurs adversaires', body: 'La fold equity se multiplie : si chacun se couche 50 % du temps, tous les deux ne se couchent que 25 % du temps, tous les trois 12,5 %. Bluffe rarement à plusieurs.', source: 'vipFoldEquity' },
      { title: 'Cotes implicites', body: 'Payer sans la cote se justifie si tu gagnes ensuite au moins mise ÷ chance de toucher − (pot + mise) quand ton tirage rentre. Il faut des tapis profonds et un tirage discret ; avec des tapis courts (tournoi), elles disparaissent.', source: 'solvedHand' },
      { title: 'Petites paires et brelan', body: 'Une paire touche un brelan 1 fois sur 8,5 au flop. Pour suivre une relance dans ce but, il faut au moins 15 à 20 fois la mise dans le tapis effectif : oui à 100 BB contre 3 BB, non à 25 BB.', source: 'setMining' },
      { title: 'Tapis effectif et SPR', body: 'Le rapport tapis ÷ pot au flop (SPR) dit à quel point tu es engagé : vers 4, une top paire peut mettre tout son tapis ; vers 15 ou plus, contrôle la taille du pot.', source: 'solvedHand' },
    ],
  },
  {
    group: 'Cash game ou tournoi',
    items: [
      { title: 'Cash game : chaque jeton vaut pareil', body: 'Tu peux toujours te recaver : on cherche la décision la plus rentable en jetons (EV), et on joue les gros pots avec les grosses mains. Les tapis sont profonds (100 BB) : les cotes implicites comptent.', source: 'takeDown' },
      { title: 'Tournoi : survivre a de la valeur', body: 'Chaque jeton gagné vaut un peu moins que le précédent et sauter est définitif (ICM). Ramasser le pot tout de suite vaut plus qu’en cash : les grosses mises qui font coucher et la fold equity gagnent en valeur, payer des tapis en perd.', source: 'takeDown' },
    ],
  },
  {
    group: 'Logique de tournoi',
    items: [
      { title: 'Début : jouer profond', body: 'Aux premiers niveaux (100 BB et plus), évite les 3-bets légers et les gros pots avec AK ou QQ ; les petites paires et connecteurs assortis se jouent pour leurs cotes implicites.', source: 'pnEarly' },
      { title: 'Deux écoles au début', body: 'Le jeu serré (mains premium) ou le « small ball » (petites relances de 2,5 à 3 BB, beaucoup de flops en position) : le second convient aux tournois à tapis profonds.', source: 'rdjDebut' },
      { title: 'ICM : la valeur d’un tapis', body: 'Tes gains ne sont pas proportionnels à tes jetons : doubler ne double pas tes gains, mais sauter te coûte tout. Près des places payées il faut donc plus d’équité pour payer un tapis (souvent 55-62 % au lieu de 50 %).', source: 'bubbleFactor' },
      { title: 'Bulle : qui attaque ?', body: 'Le gros tapis attaque les tapis moyens qui veulent entrer dans l’argent. Les tapis moyens jouent prudemment. Remplace les calls par des 3-bets ou des abandons, et défends moins ta grosse blind avec des mains comme QJo ou K10s.', source: 'icmTips' },
      { title: 'Petit tapis à la bulle', body: 'Se coucher a de la valeur (on survit) : un vol doit être plus solide. Dans l’exemple étudié, le bouton à 18 BB n’ouvre que 17 % des mains au lieu de 50 % sans bulle.', source: 'bubbleSteal' },
      { title: 'Fin de tournoi', body: 'Gros tapis : mets la pression sur les tapis moyens et évite les autres gros. Tapis moyen (20-25 BB) : attaque les tapis comparables, évite les calls marginaux contre les petits. Petit tapis (≤ 10 BB) : pousse en visant les tapis moyens.', source: 'rdjFin' },
    ],
  },
  {
    group: 'Omaha',
    items: [
      { title: 'Deux cartes, pas une de plus', body: 'Ta main utilise exactement 2 de tes 4 cartes et 3 du tableau. Quatre piques en main avec un seul pique au tableau ne font pas couleur ; une seule carte de cœur en main avec quatre cœurs au tableau non plus.', source: 'plTop30' },
      { title: 'Viser le maximum (les « nuts »)', body: 'Avec 4 cartes chacun, les grosses mains sont fréquentes : une couleur faible ou une quinte par le bas perd souvent. Préfère les mains qui font la couleur à l’As et les quintes hautes.', source: 'upswingPlo' },
      { title: 'Connectées et suitées', body: 'Les meilleures mains ont leurs quatre cartes qui travaillent ensemble : proches pour les quintes, deux à deux de la même couleur (double suitées). Plus de deux cartes d’une même couleur affaiblit la main.', source: 'upswingPlo' },
      { title: 'Les meilleures mains', body: 'AAKK double suitée est la meilleure main, devant AAJT double suitée. Même elles dépassent rarement 65 % contre une seule autre main : à l’Omaha, personne n’est très favori avant le flop.', source: 'plTop30' },
      { title: 'Méfie-toi des Rois sans rien', body: 'KK94 sans couleur ni connexion doit presque toujours toucher un brelan pour gagner. Une paire n’a de valeur que bien accompagnée.', source: 'plTop30' },
    ],
  },
  {
    group: '2-7 Triple Draw',
    items: [
      { title: 'La plus basse gagne', body: 'Au 2-7, l’As est toujours haut et les quintes et couleurs comptent contre toi. La meilleure main est 7-5-4-3-2 de couleurs différentes ; A-2-3-4-5 n’est qu’une main à l’As.', source: 'wiki27' },
      { title: 'Le 2 et le 7', body: 'Le 2 et le 7 sont les cartes clés : sans 2, impossible de faire la meilleure main. Avant le premier tirage, joue surtout des mains avec un 2 et des cartes de 7 ou moins.', source: 'pn27' },
      { title: 'Combien de cartes changer', body: 'Tirer 1 carte vers un 7 ou un 8 est excellent, 2 cartes reste jouable, 3 cartes est faible sauf dans les blinds. Garde les cartes basses différentes, jette les paires et les cartes au-dessus de 8.', source: 'tpt27' },
      { title: 'Rester servi', body: 'Une main faite à 8 ou mieux se garde presque toujours. Une main à 9 se garde aussi en général ; au dernier tirage, une main à 10 contre un joueur qui tire encore est souvent bonne.', source: 'pn27' },
      { title: 'Lire les tirages adverses', body: 'Le nombre de cartes que change un adversaire en dit long : un joueur servi a une main faite, celui qui tire 2 cartes au dernier tour a peu de chances. Les Stats en tiennent compte.', source: 'pn27' },
    ],
  },
];
