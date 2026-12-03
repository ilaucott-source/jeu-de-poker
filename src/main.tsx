import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/marcellus/latin-400.css'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App.tsx'

// iPad/iPhone (appli installée) : depuis iOS 26, la zone d'affichage annoncée à la page est parfois fausse
// au lancement ou au retour dans l'appli (plus courte que l'écran : bande noire en bas ; ou décalée vers le
// haut : barre Menu/Stats sous l'heure). Le document ne défile jamais (index.css) ; ici on cale l'appli
// sur l'écran réel quand elle est en plein écran, et on revérifie régulièrement.
const rootStyle = document.documentElement.style;
const typing = () => {
  const el = document.activeElement;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
};
const standalone =
  (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
/** Hauteur de l'écran dans l'orientation actuelle, si l'appli l'occupe en entier (pas d'écran partagé). */
const fullScreenHeight = (): number | null => {
  if (!standalone || !window.screen) return null;
  const long = Math.max(screen.width, screen.height);
  const short = Math.min(screen.width, screen.height);
  const landscape = window.innerWidth > window.innerHeight;
  const sw = landscape ? long : short;
  const sh = landscape ? short : long;
  // largeur = celle de l'écran : l'appli est en plein écran (sinon Split View / Stage Manager : on ne force rien)
  return Math.abs(window.innerWidth - sw) <= 2 ? sh : null;
};
const viewportInfo = () => {
  const vv = window.visualViewport;
  return {
    standalone,
    screen: `${screen.width}×${screen.height}`,
    inner: `${window.innerWidth}×${window.innerHeight}`,
    client: `${document.documentElement.clientWidth}×${document.documentElement.clientHeight}`,
    vv: vv ? `${Math.round(vv.width)}×${Math.round(vv.height)} @${Math.round(vv.offsetTop)} ×${vv.scale.toFixed(2)}` : '—',
    scroll: `${window.scrollX},${window.scrollY}`,
    app: `${rootStyle.getPropertyValue('--app-h')} @${rootStyle.getPropertyValue('--app-top')}`,
    root: (() => {
      const r = document.getElementById('root')?.getBoundingClientRect();
      return r ? `${Math.round(r.top)}→${Math.round(r.bottom)}` : '—';
    })(),
  };
};
const syncViewport = () => {
  // pendant la saisie, iOS place lui-même le champ au-dessus du clavier : on n'y touche pas
  if (typing()) return;
  const vv = window.visualViewport;
  // zoom par pincement : on laisse faire le navigateur
  const zoomed = !!vv && Math.abs(vv.scale - 1) > 0.01;
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  const full = zoomed ? null : fullScreenHeight();
  // en plein écran, la vraie hauteur est celle de l'écran, quoi qu'annonce iOS ; on ne décale rien
  const h = full ?? (vv && !zoomed ? vv.height : window.innerHeight);
  const top = full !== null ? 0 : vv && !zoomed ? Math.max(0, vv.offsetTop) : 0;
  const hs = `${Math.round(h)}px`;
  const ts = `${Math.round(top)}px`;
  if (rootStyle.getPropertyValue('--app-h') !== hs) rootStyle.setProperty('--app-h', hs);
  if (rootStyle.getPropertyValue('--app-top') !== ts) rootStyle.setProperty('--app-top', ts);
};
let raf = 0;
const schedule = () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(syncViewport);
};
// iOS met parfois à jour les mesures avec retard : on revérifie un peu plus tard
const scheduleLate = () => {
  schedule();
  setTimeout(schedule, 120);
  setTimeout(schedule, 450);
  setTimeout(schedule, 1200);
};
syncViewport();
window.visualViewport?.addEventListener('resize', schedule);
window.visualViewport?.addEventListener('scroll', schedule);
window.addEventListener('resize', scheduleLate);
window.addEventListener('scroll', schedule);
window.addEventListener('orientationchange', scheduleLate);
window.addEventListener('pageshow', scheduleLate);
window.addEventListener('focus', scheduleLate);
document.addEventListener('focusout', scheduleLate);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && scheduleLate());
// filet de sécurité : iOS ne prévient pas toujours quand il corrige ses mesures
setInterval(() => document.visibilityState === 'visible' && schedule(), 1000);

// Diagnostic (si le problème revient) : 5 touches rapides sur le titre en haut de la table
// affichent les mesures de l'écran ; on en fait une capture pour comprendre ce qu'annonce iOS.
let taps: number[] = [];
let diag: HTMLDivElement | null = null;
let diagTimer = 0;
document.addEventListener('click', (e) => {
  if (!(e.target as Element | null)?.closest?.('.topbar .title')) return;
  const now = Date.now();
  taps = [...taps.filter((t) => now - t < 2000), now];
  if (taps.length < 5) return;
  taps = [];
  if (diag) {
    diag.remove();
    diag = null;
    clearInterval(diagTimer);
    return;
  }
  diag = document.createElement('div');
  diag.style.cssText =
    'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9999;padding:12px 16px;border-radius:12px;background:#000e;color:#f3ecdc;font:12px/1.5 ui-monospace,monospace;white-space:pre;border:1px solid #d8b46a;pointer-events:none';
  document.body.appendChild(diag);
  const paint = () => {
    if (diag) diag.textContent = Object.entries(viewportInfo()).map(([k, v]) => `${k}: ${v}`).join('\n');
  };
  paint();
  diagTimer = window.setInterval(paint, 500);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
