import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/marcellus/latin-400.css'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App.tsx'

// iPad/iPhone (appli installée) : le clavier, une rotation ou un retour d'arrière-plan peuvent laisser
// la zone visible décalée ou mal dimensionnée, et le haut de l'écran (Menu, Stats, son) hors de portée.
// Le document ne défile jamais (index.css) ; ici on cale l'appli sur la zone réellement visible.
const rootStyle = document.documentElement.style;
const typing = () => {
  const el = document.activeElement;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
};
const syncViewport = () => {
  // pendant la saisie, iOS place lui-même le champ au-dessus du clavier : on n'y touche pas
  if (typing()) return;
  const vv = window.visualViewport;
  // zoom par pincement : on laisse faire le navigateur
  const zoomed = !!vv && Math.abs(vv.scale - 1) > 0.01;
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  const h = vv && !zoomed ? vv.height : window.innerHeight;
  const top = vv && !zoomed ? Math.max(0, vv.offsetTop) : 0;
  rootStyle.setProperty('--app-h', `${Math.round(h)}px`);
  rootStyle.setProperty('--app-top', `${Math.round(top)}px`);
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
};
syncViewport();
window.visualViewport?.addEventListener('resize', schedule);
window.visualViewport?.addEventListener('scroll', schedule);
window.addEventListener('resize', scheduleLate);
window.addEventListener('scroll', schedule);
window.addEventListener('orientationchange', scheduleLate);
window.addEventListener('pageshow', scheduleLate);
document.addEventListener('focusout', scheduleLate);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && scheduleLate());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
