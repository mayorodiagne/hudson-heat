// Records et réglages : localStorage, doublé par un cookie car certaines TV vident localStorage.
// L'origine est partagée avec d'autres applications : on ne touche qu'aux clés « hudson-heat. », et le cookie est limité au dossier du jeu.
const PRE = 'hudson-heat.', NOM = 'hudson-heat', DOSSIER = location.pathname.replace(/[^/]*$/, '') || '/';
const memoire = new Map();
const lire = () => { const m = document.cookie.match(/(?:^|;\s*)hudson-heat=([^;]*)/), o = new Map(); if (m) for (const p of m[1].split('&')) { const i = p.indexOf('='); if (i > 0) try { o.set(decodeURIComponent(p.slice(0, i)), decodeURIComponent(p.slice(i + 1))); } catch { /* morceau illisible : ignoré */ } } return o; };
const ecrire = () => { try { document.cookie = `${NOM}=${[...memoire].map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&')};path=${DOSSIER};max-age=34560000;samesite=lax${location.protocol === 'https:' ? ';secure' : ''}`; } catch { /* cookies refusés */ } };
const local = { get(k) { try { return localStorage.getItem(PRE + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(PRE + k, v); } catch { /* indisponible */ } }, del(k) { try { localStorage.removeItem(PRE + k); } catch { /* indisponible */ } } };
export const stockage = {
  // Un record ne redescend jamais : on garde la plus grande des deux copies.
  get(k) { const a = local.get(k), b = memoire.get(k) ?? null; if (a === null || a === b) return b ?? a; if (b !== null && k.startsWith('record.') && Number(b) > Number(a)) return b; return a; },
  set(k, v) { v = String(v); memoire.set(k, v); local.set(k, v); ecrire(); },
  suppr(k) { memoire.delete(k); local.del(k); ecrire(); },
};
// Au démarrage : réunit les deux copies et répare celle qui a été perdue.
try { for (const [k, v] of lire()) memoire.set(k, v); } catch { /* cookies refusés */ }
try { for (let i = 0; i < localStorage.length; i++) { const c = localStorage.key(i); if (c && c.startsWith(PRE)) { const k = c.slice(PRE.length); memoire.set(k, stockage.get(k)); } } } catch { /* indisponible */ }
for (const [k, v] of memoire) if (local.get(k) !== v) local.set(k, v);
if (memoire.size) ecrire();
