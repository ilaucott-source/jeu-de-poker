import { useEffect, useState } from 'react';
import type { BettingStructure, GameVariant } from './engine/holdem';
import { VARIANT_FR } from './engine/variant';
import type { CashGameOptions, GameMode } from './game/useCashGame';
import { BOT_STYLES, LEVEL_FR, type BotLevel } from './engine/bots';
import { SPEED, type TourneySpeed } from './game/tournament';
import { Table } from './ui/Table';
import { Progress } from './ui/Progress';
import { Calculator } from './ui/Calculator';
import { SyncPanel } from './ui/SyncPanel';
import { OnlineScreen } from './ui/OnlineScreen';
import { startSync, syncAvailable, useSyncStatus } from './sync/cloud';
import { clearGame, loadGame, onSaveChange, type SavedGame } from './game/save';
import { PACE, type BotPace } from './engine/thinking';
import { TIMER_PRESETS, type TimerPreset } from './game/timer';

function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={o.v === value} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [opts, setOptsRaw] = useState<CashGameOptions>(() => {
    const base: CashGameOptions = { mode: 'cash', structure: 'NL', bigBlind: 2, buyInBB: 100, bots: 5, level: 'moyen', speed: 'normal', pace: 'normal', timer: 'relaxed' };
    try {
      return { ...base, ...JSON.parse(localStorage.getItem('poker-menu') ?? '{}') };
    } catch {
      return base;
    }
  });
  const setOpts = (o: CashGameOptions) => {
    setOptsRaw(o);
    try {
      localStorage.setItem('poker-menu', JSON.stringify(o));
    } catch {
      /* rien */
    }
  };
  const [game, setGame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(false);
  const [calc, setCalc] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  // lien d'invitation : ?table=CODE ouvre directement l'écran « entre amis »
  const [inviteCode] = useState(() => {
    try {
      const c = new URLSearchParams(location.search).get('table');
      if (c) history.replaceState(null, '', location.pathname);
      return c;
    } catch {
      return null;
    }
  });
  const [online, setOnline] = useState(!!inviteCode && syncAvailable);
  const sync = useSyncStatus();
  useEffect(() => startSync(), []);
  const [saved, setSaved] = useState<SavedGame | null>(() => loadGame());
  const [resumeGame, setResumeGame] = useState<SavedGame | null>(null);
  useEffect(() => {
    const off = onSaveChange((g) => {
      if (!playing) setSaved(g && !g.over ? g : null);
    });
    return () => {
      off();
    };
  }, [playing]);

  if (playing)
    return (
      <Table
        key={game}
        options={resumeGame?.opts ?? opts}
        resume={resumeGame}
        onQuit={() => {
          setPlaying(false);
          setResumeGame(null);
          setSaved(loadGame());
        }}
        onReplay={() => {
          clearGame();
          setResumeGame(null);
          setGame((g) => g + 1);
        }}
      />
    );
  if (online) return <OnlineScreen opts={opts} initialCode={inviteCode} onClose={() => setOnline(false)} />;
  if (progress) return <Progress onClose={() => setProgress(false)} />;
  if (calc) return <Calculator onClose={() => setCalc(false)} />;
  const tourney = opts.mode === 'tournament';

  return (
    <div className={`menu-screen ${tourney ? 'tourney' : ''}`}>
      <div className={`menu ${saved ? 'has-save' : ''}`}>
        <div className="brand">
          <span className="emblem" aria-hidden="true"><span>♠</span></span>
          <h1>Jeu de Poker</h1>
          <p className="sub">{VARIANT_FR[opts.variant ?? 'holdem']}</p>
          <div className="game-switch">
            <Segmented<GameVariant>
              label="Jeu"
              value={opts.variant ?? 'holdem'}
              // l'Omaha se joue presque toujours en Pot Limit, le 2-7 Triple Draw en Limit, à 6 au plus
              onChange={(v) =>
                setOpts({
                  ...opts,
                  variant: v,
                  structure: v === 'draw27' ? 'FL' : v === 'omaha' && opts.structure !== 'FL' ? 'PL' : v === 'holdem' && opts.variant !== 'holdem' ? 'NL' : opts.structure,
                  bots: v === 'draw27' ? Math.min(5, opts.bots) : opts.bots,
                })
              }
              options={[
                { v: 'holdem', label: "Hold'em" },
                { v: 'omaha', label: 'Omaha' },
                { v: 'draw27', label: '2-7 Triple Draw' },
              ]}
            />
          </div>
        </div>
        {opts.variant === 'omaha' && <p className="note game-note">Omaha : 4 cartes chacun ; ta main utilise exactement 2 de tes cartes et 3 du tableau.</p>}
        {opts.variant === 'draw27' && <p className="note game-note">2-7 Triple Draw : 5 cartes chacun, trois occasions de les changer, et la main la plus basse gagne (l’As est haut, quintes et couleurs comptent contre toi).</p>}
        <div className="field">
          <span>Mode</span>
          <Segmented<GameMode>
            label="Mode"
            value={opts.mode}
            onChange={(v) => setOpts({ ...opts, mode: v, timer: v === 'tournament' && opts.timer === 'relaxed' ? 'normal' : v === 'cash' && opts.timer === 'normal' ? 'relaxed' : opts.timer })}
            options={[
              { v: 'cash', label: 'Cash game' },
              { v: 'tournament', label: 'Tournoi' },
            ]}
          />
        </div>
        <div className="field">
          <span>Variante</span>
          <Segmented<BettingStructure>
            label="Variante"
            value={opts.structure}
            onChange={(v) => setOpts({ ...opts, structure: v })}
            options={
              opts.variant === 'draw27'
                ? [{ v: 'FL', label: 'Limit (la règle du Triple Draw)' }]
                : [
                    { v: 'NL', label: 'No Limit' },
                    { v: 'PL', label: 'Pot Limit' },
                    { v: 'FL', label: 'Limit' },
                  ]
            }
          />
        </div>
        <div className="field">
          <span>Adversaires ({opts.bots + 1} joueurs à la table)</span>
          <Segmented<number> label="Adversaires" value={opts.bots} onChange={(v) => setOpts({ ...opts, bots: v })} options={(opts.variant === 'draw27' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7, 8, 9]).map((n) => ({ v: n, label: String(n) }))} />
        </div>
        <div className="field">
          <span>Niveau des adversaires</span>
          <Segmented<BotLevel | 'mix'>
            label="Niveau"
            value={opts.level}
            onChange={(v) => setOpts({ ...opts, level: v })}
            options={(['facile', 'moyen', 'difficile', 'expert', 'mix'] as const).map((v) => ({ v, label: LEVEL_FR[v] }))}
          />
          <p className="note">
            {opts.level === 'mix'
              ? 'Adversaires tirés au hasard parmi les neuf personnages, tous niveaux confondus.'
              : `Surtout ${BOT_STYLES.filter((b) => b.level === opts.level).map((b) => `${b.name} (${b.blurb})`).join(', ')}, avec parfois un profil d'un niveau voisin.`}{' '}
            Adversaires et places tirés au hasard à chaque partie ; un même profil peut revenir deux fois.
          </p>
        </div>
        {tourney && (
          <div className="field">
            <span>Vitesse du tournoi</span>
            <Segmented<TourneySpeed>
              label="Vitesse"
              value={opts.speed}
              onChange={(v) => setOpts({ ...opts, speed: v })}
              options={(['normal', 'turbo'] as const).map((v) => ({ v, label: SPEED[v].label }))}
            />
            <p className="note">Chacun commence avec 1 500 jetons. {SPEED[opts.speed].hint} Le dernier joueur en lice gagne.</p>
          </div>
        )}
        <div className="field">
          <span>Rythme des adversaires</span>
          <Segmented<BotPace>
            label="Rythme des adversaires"
            value={opts.pace ?? 'normal'}
            onChange={(v) => setOpts({ ...opts, pace: v })}
            options={(['rapide', 'normal', 'realiste'] as const).map((v) => ({ v, label: PACE[v].label }))}
          />
          <p className="note">{PACE[opts.pace ?? 'normal'].hint}</p>
        </div>
        <div className="field">
          <label htmlFor="timer">Temps pour jouer</label>
          <select id="timer" value={opts.timer} onChange={(e) => setOpts({ ...opts, timer: e.target.value as TimerPreset })}>
            {(Object.keys(TIMER_PRESETS) as TimerPreset[]).map((k) => <option key={k} value={k}>{TIMER_PRESETS[k].label}</option>)}
          </select>
        </div>
        <p className="note">{TIMER_PRESETS[opts.timer].hint} Ensuite une banque de temps prend le relais.</p>
        {saved && (
          <div className="resume-card">
            <div>
              <b>Partie en cours</b>
              <small>
                {VARIANT_FR[saved.opts.variant ?? 'holdem']} · {saved.opts.mode === 'tournament' ? 'Tournoi' : 'Cash game'} · {saved.seats.length} joueurs · main n°{saved.handNo} · tes jetons :{' '}
                {saved.seats.find((x) => x.id === 'hero')?.stack ?? 0} ·{' '}
                {new Date(saved.ts).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </small>
            </div>
            <button
              className="primary"
              onClick={() => {
                setResumeGame(saved);
                setGame((g) => g + 1);
                setPlaying(true);
              }}
            >
              Reprendre
            </button>
            <button
              className="ghost abandon"
              onClick={() => {
                if (!window.confirm('Abandonner la partie en cours ? Elle sera effacée (les mains déjà jouées restent dans ta progression).')) return;
                clearGame();
                setSaved(null);
              }}
            >
              Abandonner
            </button>
          </div>
        )}
        <button
          className="primary big"
          onClick={() => {
            clearGame();
            setSaved(null);
            setResumeGame(null);
            setGame((g) => g + 1);
            setPlaying(true);
          }}
        >
          {saved ? 'Nouvelle partie' : 'Jouer'}
        </button>
        {syncAvailable && (
          <button className="progress-link friends-link" onClick={() => setOnline(true)}>
            ♣ Jouer avec des amis · table privée avec un code
          </button>
        )}
        <button className="progress-link" onClick={() => setProgress(true)}>Ma progression · statistiques et analyse des mains</button>
        <button className="progress-link" onClick={() => setCalc(true)}>Calculateur de probabilités</button>
        {syncAvailable && (
          <button className="progress-link sync-link" onClick={() => setSyncOpen(true)}>
            {sync.user ? `☁︎ Synchronisé · ${sync.user.email}` : '☁︎ Retrouver mes parties sur tous mes appareils'}
          </button>
        )}
        {syncOpen && <SyncPanel onClose={() => setSyncOpen(false)} />}
      </div>
    </div>
  );
}
