// Interface : écran titre, affichage en jeu, mini-carte, pause et fin.
import { KMH } from '../core/config.js';
import { clamp, wrap, hyp } from '../core/util.js';
import { AVX, STZ, BRIDGE, MEGA, CITY, EAST, PARK } from '../world/city.js';
import { COURSES } from '../game/modes/duel.js';
import { NIVEAUX, borneNiveau } from '../game/niveaux.js';
import { stockage } from '../core/stockage.js';
import { AIDE_TV, AIDE_MANETTE } from './navtv.js';
import { PanneauEcole } from './ecole.js';

const $ = (s) => document.querySelector(s);
const nf = new Intl.NumberFormat('fr-FR');
const KEY = 'record.';
// Un record par mode et par niveau ; le niveau 3 garde l'ancienne clé, donc les anciens records.
const cle = (m, n) => KEY + m + (n === 3 ? '' : '.n' + n);
export const COULEURS = ['#19c8ff', '#8bff3a', '#ffd21a', '#b45cff', '#ff7a1a'];
export const records = {
  get(m, n = 3) { return Number(stockage.get(cle(m, n))) || 0; },
  set(m, v, n = 3) { stockage.set(cle(m, n), v); },
};
const KEYS = [['<kbd>Z Q S D</kbd> ou <kbd>← ↑ ↓ →</kbd>', 'Piloter'], ['<kbd>Espace</kbd>', 'Frein à main (dérapage)'], ['<kbd>Maj</kbd>', 'Nitro'], ['<kbd>↓</kbd> en l’air', 'Backflip'], ['<kbd>↑</kbd> relâché puis pressé en l’air', 'Frontflip'], ['<kbd>Espace</kbd> + <kbd>←→</kbd> en l’air', '360°'], ['<kbd>R</kbd>', 'Se replacer'], ['<kbd>P</kbd>', 'Pause'], ['<kbd>M</kbd>', 'Son']];
const TKEYS = [['◀ ▶', 'Tourner'], ['Gaz', 'automatique'], ['▼ en l’air', 'Backflip'], ['▲ en l’air', 'Frontflip'], ['DRIFT', 'recharge la nitro']];

export class Hud {
  constructor(game) {
    this.g = game; this.el = {}; for (const id of ['hud', 'score', 'combo', 'combo-x', 'combo-bar', 'time', 'time-sub', 'arrow', 'dist', 'stars', 'cop-state', 'hp', 'fug-lbl', 'fug-state', 'pos', 'lap', 'map', 'speedo', 'speed', 'arc', 'arc2', 'pops', 'big', 'warn', 'warn-t', 'title', 'pause', 'end', 'cards', 'courses', 'touch', 'rank']) this.el[id] = document.getElementById(id);
    this.txt = {}; this.arrowSvg = this.el.arrow.firstElementChild; this.hpI = this.el.hp.firstElementChild; this.warnI = this.el.warn.querySelector('i'); this.starEls = [...this.el.stars.children]; this.posB = this.el.pos.querySelector('b'); this.posS = this.el.pos.querySelector('sup');
    this.pops = Array.from({ length: 5 }, () => { const d = document.createElement('div'); d.append(document.createElement('span'), document.createElement('small')); this.el.pops.append(d); return d; }); this.popI = 0; this.n = 0; this.shown = 0;
    this.sel = 0; this.course = 0; COURSES.forEach((c, i) => { const s = document.createElement('span'); s.textContent = c.name; s.title = c.desc; s.dataset.course = i; this.el.courses.append(s); });
    const kh = (a) => a.map(([k, t]) => `<div>${k} ${t}</div>`).join(''); this.setKeys = (touch) => { document.getElementById('keys').innerHTML = document.getElementById('keys2').innerHTML = kh(touch === 'manette' ? AIDE_MANETTE : touch === 'tv' ? AIDE_TV : touch ? TKEYS : KEYS); }; this.setKeys(false); this.cadence = 2;
    const niv = borneNiveau(stockage.get('niveau'));
    this.nivEls = [...document.querySelectorAll('.niveaux')]; for (const d of this.nivEls) d.innerHTML = '<span class="lbl">Difficulté</span>' + NIVEAUX.map((n, i) => `<button data-niveau="${i + 1}" title="${n.nom}">${i + 1}</button>`).join('') + '<b></b><kbd>N</kbd>';
    // classement permanent du DUEL : six lignes réutilisées
    this.rows = Array.from({ length: 6 }, () => { const li = document.createElement('li'), r = { li, n: document.createElement('b'), c: document.createElement('i'), nom: document.createElement('span'), e: document.createElement('em'), k: '' }; li.append(r.n, r.c, r.nom, r.e); this.el.rank.append(li); return r; }); this.tri = []; this.past = Array.from({ length: 5 }, () => ({ on: false, X: 0, Y: 0, ux: 0, uy: 1, out: false }));
    this.ecole = new PanneauEcole(this.el.hud); this._map(); this.setNiveau(niv); this.select(0);
  }
  // N'écrit dans le DOM que si la valeur change.
  t(id, v) { if (this.txt[id] !== v) { this.txt[id] = v; this.el[id].textContent = v; } }
  cls(el, c, on) { if (el.classList.contains(c) !== on) el.classList.toggle(c, on); }

  show(name) { for (const s of ['title', 'pause', 'end', 'son', 'manette']) if (this.el[s]) this.cls(this.el[s], 'hidden', s !== name); this.cls(this.el.hud, 'hidden', name === 'title'); this.ecole.el.style.visibility = name === 'play' ? '' : 'hidden'; if (name === 'title') this.refreshRecords(); }
  setNiveau(n) { this.niveau = n > 5 ? 1 : n < 1 ? 5 : n; stockage.set('niveau', this.niveau); for (const d of this.nivEls) { for (const b of d.querySelectorAll('button')) { const on = Number(b.dataset.niveau) === this.niveau; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); } d.querySelector('b').textContent = NIVEAUX[this.niveau - 1].nom; } this.refreshRecords(); }
  refreshRecords() { for (const c of this.el.cards.children) { const r = records.get(c.dataset.mode, this.niveau); c.querySelector('.rec b').textContent = r ? nf.format(r) : 'à établir'; } }
  select(i) { this.sel = (i + 3) % 3; [...this.el.cards.children].forEach((c, k) => { c.classList.toggle('sel', k === this.sel); c.setAttribute('aria-selected', k === this.sel); }); this.setCourse(this.course); }
  setCourse(i) { this.course = (i + 3) % 3; [...this.el.courses.children].forEach((c, k) => c.classList.toggle('sel', k === this.course)); }
  get mode() { return ['cavale', 'traque', 'duel'][this.sel]; }

  begin(mode) { this.el.hud.className = mode; for (const e of [this.el.pause, this.el.end]) this.cls(e, 'ecole', mode === 'ecole'); this.ecole.cle = ''; this.shown = 0; this.txt = {}; this.tri.length = 0; for (const r of this.g.modes.duel.racers) r.place = 0; for (const p of this.pops) p.className = ''; this.el.big.className = ''; this.el.warn.className = ''; this.cls(this.el.combo, 'on', false); this.el.score.textContent = '0'; }
  pop(text, pts) { const d = this.pops[this.popI++ % 5]; for (const p of this.pops) if (p !== d && p.className) { if (p.style.top === '0px') p.style.top = '-1.15em'; else p.className = ''; } d.className = ''; d.style.top = '0px'; d.children[0].textContent = text; d.children[1].textContent = pts ? '+' + nf.format(pts) : ''; void d.offsetWidth; d.className = 'go'; }
  bigText(t) { const b = this.el.big; b.className = ''; b.textContent = t; void b.offsetWidth; b.className = 'go'; }

  update(camYaw) {
    const g = this.g, p = g.player, S = g.score, m = g.mode; this.n++;
    this.shown += (S.total - this.shown) * 0.2; if (S.total - this.shown < 1) this.shown = S.total; this.t('score', nf.format(Math.round(this.shown)));
    this.cls(this.el.combo, 'on', S.combo > 1 || S.events > 0); if (S.events > 0) { this.t('combo-x', 'COMBO x' + S.combo); this.el['combo-bar'].style.transform = `scaleX(${clamp(S.timer / S.window, 0, 1).toFixed(3)})`; }
    const kmh = Math.round(Math.abs(p.speed) * KMH); this.t('speed', String(kmh)); this.el.arc.style.strokeDasharray = `${(clamp(kmh / 260, 0, 1) * 100).toFixed(1)} 200`; this.el.arc2.style.strokeDasharray = `${p.nitro.toFixed(1)} 200`; this.cls(this.el.speedo, 'boost', p.boosting); this.cls(this.el.speedo, 'fast', kmh > 195);
    // temps
    if (m.id === 'ecole') this.ecole.maj(m);
    else if (m.id === 'duel') { const t = Math.max(0, g.time - 2.4); this.t('time', `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`); this.t('time-sub', m.order > 0 ? `Fin dans ${Math.ceil(40 - m.finishT)} s` : m.C.name); this.cls(this.el.time, 'low', m.order > 0); }
    else { const t = Math.max(0, m.timeLeft); this.t('time', t < 10 ? t.toFixed(1).replace('.', ',') : String(Math.ceil(t))); this.cls(this.el.time, 'low', t < 10); this.t('time-sub', m.id === 'cavale' ? `Checkpoint ${m.n + 1}` : `${m.arrests} arrestation${m.arrests > 1 ? 's' : ''}`); }
    // flèche vers l'objectif
    const b = g.beacons[0]; if (b.on) { const dx = b.x - p.x, dz = b.z - p.z, a = wrap(camYaw - Math.atan2(dx, dz)); this.arrowSvg.style.transform = `rotateX(48deg) rotateZ(${((a * 180) / Math.PI).toFixed(1)}deg)`; this.t('dist', Math.round(hyp(dx, dz)) + ' m'); } this.el.arrow.style.visibility = this.el.dist.style.visibility = b.on ? 'visible' : 'hidden';
    let warn = '', wk = 0;
    if (m.id === 'cavale') { for (let i = 0; i < 5; i++) this.cls(this.starEls[i], 'on', i < m.stars); this.cls(this.el.stars, 'lost', g.police.unseenT > 1); this.t('cop-state', g.police.unseenT > 5 ? 'Police semée' : g.police.unseenT > 1 ? 'Ils vous cherchent…' : g.police.nearest < 40 ? 'Police au contact' : ''); if (g.bust > 0.25) { warn = 'BOUGEZ !'; wk = g.bust / 3; } }
    else if (m.id === 'traque') { this.t('fug-lbl', `FUGITIF Nº ${m.level}`); this.hpI.style.transform = `scaleX(${(m.hp / 100).toFixed(3)})`; this.t('fug-state', m.pause > 0 ? 'Arrêté !' : m.draft ? 'Dans le sillage' : ''); if (m.lost > 0.2) { warn = 'FUGITIF TROP LOIN'; wk = m.lost / g.diff.traque.perte; } }
    else if (m.id === 'duel') { const q = m.pos; if (this.txt.pos !== q) { this.txt.pos = q; this.posB.textContent = q; this.posS.textContent = q === 1 ? 'er' : 'e'; } this.t('lap', `TOUR ${Math.min(m.C.laps, m.racers[0].lap + 1)} / ${m.C.laps}`); }
    this.cls(this.el.warn, 'on', !!warn); if (warn) { this.t('warn-t', warn); this.warnI.style.transform = `scaleX(${clamp(wk, 0, 1).toFixed(3)})`; }
    if (this.n % this.cadence === 0) this._drawMap(); if (m.id === 'duel' && (this.n % 8 === 1 || m.pos !== this.rp)) { this.rp = m.pos; this._rank(m); }
  }

  // ---------- mini-carte ----------
  _map() {
    const K = (this.K = 0.6), ox = (this.ox = 760), oz = (this.oz = 620), c = (this.mapBg = document.createElement('canvas')); c.width = 1800 * K; c.height = 1240 * K; const x = c.getContext('2d'); x.scale(K, K); x.translate(ox, oz);
    const R = (a, b, d, e, col) => { x.fillStyle = col; x.fillRect(a, d, b - a, e - d); };
    R(-760, 1040, -620, 620, '#1d2c58'); R(CITY.x0, CITY.x1, CITY.z0, CITY.z1, '#4a3a5e'); R(EAST.x0, EAST.x1, EAST.z0, EAST.z1, '#4a3a5e'); for (const p of this.g.city.piers) R(p.x0, p.x1, p.z0, p.z1, '#6b5060');
    for (const r of this.g.city.roads) { const h = r.hw + 3; if (r.av) R(r.a.x - h, r.a.x + h, r.a.z - 9, r.b.z + 9, '#d9cbe0'); else R(r.a.x - 14, r.b.x + 14, r.a.z - h, r.a.z + h, '#d9cbe0'); }
    R(PARK.x0, PARK.x1, PARK.z0, PARK.z1, '#3f8a56'); x.fillStyle = '#2a4a88'; x.beginPath(); x.ellipse(120, 250, 36, 16, 0, 0, 7); x.fill(); R(112, 128, 109, 391, '#d9cbe0');
    R(MEGA.x0, MEGA.x0 + MEGA.L, MEGA.z - 8, MEGA.z + 8, '#ff2d8a'); R(MEGA.x0 + MEGA.L + MEGA.gap, MEGA.x0 + 2 * MEGA.L + MEGA.gap, MEGA.z - 8, MEGA.z + 8, '#ff2d8a');
    for (const b of this.g.city.blocks) { if (b.type === 'alleyX') R(b.x0 - 6, b.x1 + 6, b.cz - 6, b.cz + 6, '#b9a6c6'); if (b.type === 'alleyZ') R(b.cx - 6, b.cx + 6, b.z0 - 5, b.z1 + 5, '#b9a6c6'); if (b.roof) R(b.x0, b.x1, b.z0, b.z1, '#2f8fa6'); if (['parvis', 'plaza', 'plazaS', 'chantierN', 'chantierS'].includes(b.type)) R(b.x0, b.type.startsWith('plaza') ? b.x0 + 45 : b.x1, b.z0, b.z1, '#8b7a98'); }
    x.fillStyle = '#ff9a1a'; for (const j of this.g.city.jumps) { const s = j.solids[0]; x.fillRect(s.x0 - 2, s.z0, s.x1 - s.x0 + 4, s.z1 - s.z0); }
    this.mc = this.el.map.getContext('2d');
  }
  _drawMap() {
    const c = this.mc, g = this.g, p = g.player, S = 440, duel = g.mode.id === 'duel', z = duel ? 1 : 0.72, K = this.K, traque = g.mode.id === 'traque';
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#1d2c58'; c.fillRect(0, 0, S, S);
    // repère : avant de la moto vers le haut
    const rot = p.yaw + Math.PI, cs = Math.cos(rot), sn = Math.sin(rot), CX = S / 2, CY = S * 0.58;
    c.translate(CX, CY); c.scale(z, z); c.transform(cs, sn, -sn, cs, 0, 0); c.translate(-p.x, -p.z); c.drawImage(this.mapBg, -this.ox, -this.oz, this.mapBg.width / K, this.mapBg.height / K); c.setTransform(1, 0, 0, 1, 0, 0);
    // Points dessinés à l'écran : hors du cadre, ils restent collés au bord, dans leur direction.
    const dot = (x, y, r, col, edge) => {
      const dx = x - p.x, dz = y - p.z; let X = CX + (cs * dx - sn * dz) * z, Y = CY + (sn * dx + cs * dz) * z; const ex = X - S / 2, ey = Y - S / 2, d = Math.sqrt(ex * ex + ey * ey), R = S / 2 - r - 7; if (d > R) { if (!edge) return; X = S / 2 + (ex * R) / d; Y = S / 2 + (ey * R) / d; }
      c.fillStyle = col; c.beginPath(); c.arc(X, Y, r, 0, 6.3); c.fill();
    };
    const b1 = g.beacons[1], b0 = g.beacons[0]; if (b1.on) dot(b1.x, b1.z, 10, '#b9a0ff', true); if (b0.on && b0.kind !== 'fugitif') dot(b0.x, b0.z, 15, '#19e0ff', true);
    const f = Math.floor(performance.now() / 180) % 2; for (const k of g.police.cops) if (k.on) dot(k.v.x, k.v.z, 11, f ? '#ff2a3a' : '#2a6aff', false); if (g.police.block.on) dot(g.police.block.x, g.police.block.z, 14, '#ff2a3a', false);
    c.font = '900 23px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (traque && g.bikes[0].on) dot(g.bikes[0].v.x, g.bikes[0].v.z, 15, '#ff2a3a', true);
    if (duel) {
      // En peloton, les pastilles s'écartent un peu les unes des autres et de la moto : les cinq rivaux restent lisibles.
      const Q = this.past, R = S / 2 - 22; for (let i = 0; i < 5; i++) { const r = g.mode.racers[i + 1], q = Q[i], dx = r.v.x - p.x, dz = r.v.z - p.z; q.on = r.b && r.b.on; q.X = CX + (cs * dx - sn * dz) * z; q.Y = CY + (sn * dx + cs * dz) * z; const ex = q.X - S / 2, ey = q.Y - S / 2, d = Math.sqrt(ex * ex + ey * ey); q.out = d > R + 30; q.ux = d ? ex / d : 0; q.uy = d ? ey / d : 1; }
      for (let it = 0; it < 6; it++) {
        for (let i = 0; i < 5; i++) { const a = Q[i]; if (!a.on) continue; let ex = a.X - CX, ey = a.Y - CY, d = Math.sqrt(ex * ex + ey * ey); if (d < 38) { if (d < 0.5) { ex = i - 2; ey = 1; d = Math.sqrt(ex * ex + 1); } a.X = CX + (ex / d) * 38; a.Y = CY + (ey / d) * 38; }
          for (let j = i + 1; j < 5; j++) { const b = Q[j]; if (!b.on) continue; ex = b.X - a.X; ey = b.Y - a.Y; d = Math.sqrt(ex * ex + ey * ey); if (d >= 35) continue; if (d < 0.5) { ex = 1; ey = j - i; d = Math.sqrt(1 + ey * ey); } const k = (35 - d) / 2 / d; a.X -= ex * k; a.Y -= ey * k; b.X += ex * k; b.Y += ey * k; }
          ex = a.X - S / 2; ey = a.Y - S / 2; d = Math.sqrt(ex * ex + ey * ey); if (d > R) { a.X = S / 2 + (ex * R) / d; a.Y = S / 2 + (ey * R) / d; } }
      }
      for (let i = 4; i >= 0; i--) { const q = Q[i]; if (!q.on) continue; const r = g.mode.racers[i + 1]; c.fillStyle = '#fff';
        if (q.out) { c.beginPath(); c.moveTo(q.X + q.ux * 22, q.Y + q.uy * 22); c.lineTo(q.X - q.uy * 13 + q.ux * 8, q.Y + q.ux * 13 + q.uy * 8); c.lineTo(q.X + q.uy * 13 + q.ux * 8, q.Y - q.ux * 13 + q.uy * 8); c.closePath(); c.fill(); }
        c.beginPath(); c.arc(q.X, q.Y, 18, 0, 6.3); c.fill(); c.fillStyle = COULEURS[i]; c.beginPath(); c.arc(q.X, q.Y, 15, 0, 6.3); c.fill(); if (r.place) { c.fillStyle = '#14081f'; c.fillText(r.place, q.X, q.Y + 1.5); } }
    }
    c.setTransform(1, 0, 0, 1, CX, CY); c.fillStyle = '#fff'; c.strokeStyle = '#ff2d8a'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -23); c.lineTo(16, 17); c.lineTo(0, 8); c.lineTo(-16, 17); c.closePath(); c.stroke(); c.fill();
  }
  // Classement en direct : place, couleur, nom et écart en mètres par rapport au joueur.
  _rank(m) {
    const T = this.tri, me = m.racers[0]; if (!T.length) T.push(...m.racers); T.sort((a, b) => (a.done || 99) - (b.done || 99) || b.prog - a.prog || (a === me ? -1 : b === me ? 1 : 0));
    for (let k = 0; k < 6; k++) { const r = T[k], w = this.rows[k], moi = r === me, e = Math.round(r.prog - me.prog), txt = moi ? '' : r.done ? 'arrivé' : (e > 0 ? '+' : e < 0 ? '−' : '') + Math.abs(e) + ' m'; r.place = k + 1; const key = r.i + '|' + txt; if (w.k === key) continue; w.k = key; w.n.textContent = k + 1; w.c.style.background = moi ? '#ff2d8a' : COULEURS[r.i - 1]; w.nom.textContent = r.name; w.e.textContent = txt; this.cls(w.li, 'moi', moi); }
  }

  end(r) {
    if (r.mode === 'ecole') { stockage.set('ecole', 1); $('#e-title').textContent = r.title; $('#e-detail').textContent = r.detail; $('#e-stats').innerHTML = ''; this.show('end'); return false; }
    const old = records.get(r.mode, r.niveau), score = Math.round(r.score), isNew = score > old; if (isNew) records.set(r.mode, score, r.niveau);
    $('#e-title').textContent = r.title; $('#e-detail').textContent = `${r.detail ? r.detail + ' · ' : ''}Niveau ${r.niveau} (${NIVEAUX[r.niveau - 1].nom})`; $('#e-score b').textContent = nf.format(score); const e = $('#e-rec'); e.textContent = isNew ? (old ? `NOUVEAU RECORD ! (ancien : ${nf.format(old)})` : 'PREMIER RECORD ÉTABLI !') : `Record : ${nf.format(old)}`; e.className = isNew ? 'new' : '';
    const s = r.stats, mn = Math.floor(r.time / 60), sc = Math.floor(r.time % 60); const L = [['Plus long saut', Math.round(s.longestJump) + ' m'], ['Frôlements', s.near], ['Figures', s.tricks], ['Distance', (s.distance / 1000).toFixed(1).replace('.', ',') + ' km'], ['Meilleur combo', 'x' + s.bestCombo], ['Vitesse max', Math.round(s.topSpeed) + ' km/h'], ['Durée', `${mn}:${String(sc).padStart(2, '0')}`], ['Sauts', s.jumps], ['Chutes', s.crashes]];
    $('#e-stats').innerHTML = L.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); this.show('end'); return isNew;
  }
}
