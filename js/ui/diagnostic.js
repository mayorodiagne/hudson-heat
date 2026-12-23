// Outils de réglage devant la TV : ?fps=1 (fluidité) et ?touches=1 (codes de la télécommande). Pensés pour être lus sur une photo.
import { toucheTele } from '../core/input.js';
import { VERSION } from '../core/version.js';
import { TV } from '../core/plateforme.js';
import { Manette } from '../core/manette.js';

const infosGL = () => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g) return { v: 'WebGL 2 : ABSENT', r: '' }; const x = g.getExtension('WEBGL_debug_renderer_info'), r = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); const p = g.getExtension('WEBGL_lose_context'); if (p) p.loseContext(); return { v: 'WebGL 2 : oui', r }; } catch (e) { return { v: 'WebGL 2 : erreur ' + e.message, r: '' }; } };
const chrome = () => (navigator.userAgent.match(/Chrome\/(\d+)/) || [])[1] || '?';

const son = (A) => { const e = A.etat(); return `son ${e.moteur} · ${e.niveau.toFixed(2)}${e.muet ? ' · COUPÉ' : ''}<br>sortie ${e.sortie} · lecteur ${e.lecteur}`; };

export function afficheFps(app) {
  const d = document.createElement('div'); d.id = 'diag'; document.body.append(d); const gl = infosGL(), s = app.stage; let n = 0, t0 = performance.now(), last = t0, pire = 0;
  const f = (t) => {
    requestAnimationFrame(f); n++; pire = Math.max(pire, t - last); last = t; if (t - t0 < 500) return; const c = s.r.domElement, i = s.r.info.render;
    d.innerHTML = `<b>${((n * 1000) / (t - t0)).toFixed(0)} images/s</b><br>pire image ${pire.toFixed(0)} ms<br>qualité ${s.level} · éco ${s.eco}<br>rendu ${c.width} × ${c.height}<br>page ${innerWidth} × ${innerHeight} (dpr ${devicePixelRatio})<br>${i.calls} appels · ${Math.round(i.triangles / 1000)} k triangles<br>${son(app.audio)}<br><small></small>`;
    d.lastChild.textContent = `v${VERSION} · ${TV ? 'mode TV' : 'mode normal'} · Chrome ${chrome()} · ${gl.r}`; n = 0; t0 = t; pire = 0;
  }; requestAnimationFrame(f);
}

export function pageTouches() {
  document.getElementById('loading').classList.add('hidden'); document.body.classList.add('tv'); const P = document.createElement('main'); P.id = 'touches'; document.body.append(P); const gl = infosGL();
  let ck = 'non', ls = 'non'; try { document.cookie = 'hudson-heat-essai=1;path=' + location.pathname.replace(/[^/]*$/, ''); ck = document.cookie.includes('hudson-heat-essai=1') ? 'oui' : 'non'; document.cookie = 'hudson-heat-essai=;max-age=0;path=' + location.pathname.replace(/[^/]*$/, ''); } catch { /* refusé */ } try { localStorage.setItem('hudson-heat.essai', '1'); localStorage.removeItem('hudson-heat.essai'); ls = 'oui'; } catch { /* refusé */ }
  P.innerHTML = '<h1>Test des touches</h1><p>Appuyez sur chaque touche, brièvement puis longuement. Essayez aussi deux touches à la fois. Prenez l’écran en photo. <b>Retour trois fois de suite : quitter.</b></p><div id="t-gros">En attente d’un appui…</div><div id="t-bilan"></div><table><thead><tr><th>nº</th><th>événement</th><th>keyCode</th><th>key</th><th>code</th><th>répétée</th><th>durée tenue</th><th>dans le jeu</th></tr></thead><tbody></tbody></table><footer></footer>';
  P.querySelector('footer').textContent = `v${VERSION} · Chrome ${chrome()} · ${gl.v} ${gl.r} · page ${innerWidth} × ${innerHeight}, dpr ${devicePixelRatio} · localStorage ${ls} · cookies ${ck} · ${navigator.userAgent}`;
  const L = [], bas = new Map(), dernier = new Map(); let no = 0, maxi = 0, rafale = 0, retours = [], tb = P.querySelector('tbody'), gros = P.querySelector('#t-gros'), bilan = P.querySelector('#t-bilan');
  const cell = (tr, x) => { const c = document.createElement('td'); c.textContent = x; tr.append(c); };
  const note = (e, type) => {
    e.preventDefault(); const t = performance.now(), id = e.keyCode + '|' + e.key + '|' + e.code, nom = toucheTele(e); let duree = '';
    if (type === 'keydown') { if (!bas.has(id)) { const u = dernier.get(id); if (u && t - u < 250) rafale = Math.max(rafale, t - u); bas.set(id, { t, r: 0 }); } else bas.get(id).r++; maxi = Math.max(maxi, bas.size); duree = Math.round(t - bas.get(id).t) + ' ms'; if (nom === 'retour' && !e.repeat) { retours = retours.filter((x) => t - x < 2500); retours.push(t); if (retours.length >= 3) window.close(); } else if (nom !== 'retour') retours = []; }
    else { duree = bas.has(id) ? Math.round(t - bas.get(id).t) + ' ms' : 'appui non reçu'; bas.delete(id); dernier.set(id, t); }
    const o = { no: ++no, type, kc: e.keyCode, key: e.key || '(vide)', code: e.code || '(vide)', r: e.repeat ? 'oui' : 'non', duree, nom: nom || 'inconnue' }, p = L[0];
    if (p && type === 'keydown' && p.type === 'keydown' && p.kc === o.kc && p.key === o.key && p.code === o.code && bas.get(id).r > 0) { p.duree = o.duree; p.r = `${e.repeat ? 'oui' : 'sans signal'} × ${bas.get(id).r}`; } else { L.unshift(o); if (L.length > 12) L.pop(); }
    gros.textContent = `keyCode ${o.kc} · key ${o.key} · code ${o.code} · ${type} · ${o.duree}`; bilan.textContent = `Touches tenues en même temps : ${bas.size} (maximum vu : ${maxi})${rafale ? ` · rafales relâché/appuyé, écart jusqu’à ${Math.round(rafale)} ms` : ''}`;
    tb.replaceChildren(...L.map((x) => { const tr = document.createElement('tr'); if (x.type === 'keyup') tr.className = 'up'; for (const y of [x.no, x.type, x.kc, x.key, x.code, x.r, x.duree, x.nom]) cell(tr, y); return tr; }));
  };
  addEventListener('keydown', (e) => note(e, 'keydown')); addEventListener('keyup', (e) => note(e, 'keyup')); addEventListener('blur', () => bas.clear()); window.focus();
  const man = document.createElement('div'); man.id = 't-manette'; bilan.after(man); setInterval(() => { const L = Manette.liste(); man.textContent = L.length ? L.map((g) => `Manette : ${g.id.slice(0, 50)} · ${g.mapping || 'non standard'} · ${g.buttons.length} boutons, pressés : ${g.buttons.map((b, i) => (b.pressed ? i : -1)).filter((i) => i >= 0).join(', ') || 'aucun'} · axes ${g.axes.map((x) => x.toFixed(1)).join(' ')}`).join(' | ') : 'Manette : aucune vue (appuyez sur un de ses boutons)'; }, 100);
}
