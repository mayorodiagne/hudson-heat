// Clavier (event.code : positions physiques, donc ZQSD en AZERTY et WASD en QWERTY), tactile et télécommande de TV.
const MAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'hand', ShiftLeft: 'nitro', ShiftRight: 'nitro',
};
const ACTIONS = { KeyR: 'respawn', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', Enter: 'enter', NumpadEnter: 'enter' };
// Repli quand event.code est vide : keyCode -> code.
const REPLI = { 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 13: 'Enter', 32: 'Space', 16: 'ShiftLeft', 27: 'Escape', 8: 'Backspace', 461: 'Escape', 10009: 'Escape', 166: 'Escape', 19: 'KeyP', 179: 'KeyP', 415: 'KeyP', 10252: 'KeyP' };
const codeDe = (e) => (e.code && e.code !== 'Unidentified' ? e.code : REPLI[e.keyCode] || (e.keyCode >= 65 && e.keyCode <= 90 ? 'Key' + String.fromCharCode(e.keyCode) : e.keyCode >= 48 && e.keyCode <= 57 ? 'Digit' + (e.keyCode - 48) : ''));

// ---------- télécommande (mode TV) ----------
export const TELE = {
  37: 'gauche', 38: 'haut', 39: 'droite', 40: 'bas', 13: 'ok', 8: 'retour', 27: 'retour', 461: 'retour', 10009: 'retour', 166: 'retour',
  415: 'lecture', 19: 'lecture', 10252: 'lecture', 179: 'lecture', 427: 'ch', 33: 'ch', 428: 'ch', 34: 'ch', 18: 'menu', 93: 'menu', 462: 'menu', 458: 'guide',
};
const NOMS = { ArrowLeft: 'gauche', ArrowUp: 'haut', ArrowRight: 'droite', ArrowDown: 'bas', Enter: 'ok', GoBack: 'retour', BrowserBack: 'retour', Backspace: 'retour', Escape: 'retour', MediaPlayPause: 'lecture', MediaPlay: 'lecture', MediaPause: 'lecture', Pause: 'lecture', ChannelUp: 'ch', ChannelDown: 'ch', PageUp: 'ch', PageDown: 'ch', ContextMenu: 'menu', Guide: 'guide' };
export const toucheTele = (e) => TELE[e.keyCode] || NOMS[e.key] || NOMS[e.code] || null;
const CMD = { gauche: 'left', droite: 'right', haut: 'up', bas: 'down', ok: 'nitro', ch: 'hand' }, SENS = { gauche: 1, droite: 1, haut: 1, bas: 1 };
// Durées en ms. RELACHE : un relâché suivi d'un appui plus rapide que cela compte comme un maintien.
export const TEMPS = { RELACHE: 100, PERDU: 700, TAP: 300, NITRO: 1000, DERAPE: 900, DERAPE_MAX: 2600 };

export class Input {
  constructor() {
    this.state = { up: 0, down: 0, left: 0, right: 0, hand: 0, nitro: 0 };
    this.held = new Map();             // code -> commande
    this.touch = { up: 0, down: 0, left: 0, right: 0, hand: 0, nitro: 0 };
    this.sim = { up: 0, down: 0, left: 0, right: 0, hand: 0, nitro: 0 };
    this.autoGas = false; this.onAction = () => {}; this.onAny = () => {};
    this.tv = false; this.manette = null; this.dernier = null; this.neuf = false; this.now = () => performance.now();
    this.tele = new Map();             // touche de télécommande -> { t0, vu, fin, rep, mort }
    this.multi = false; this.repete = false; this.vole = null; this.nitroFin = 0; this.derFin = 0; this.der0 = 0; this.vol = false;
  }
  attach(target = window) {
    target.addEventListener('keydown', (e) => {
      this.onAny();
      this.dernier = { nom: toucheTele(e), code: e.keyCode, t: this.now() };
      if (this.manette) { if (this.tv && this.manette.double(this.dernier.nom, this.dernier.t)) { this.dernier.copie = true; e.preventDefault(); return; } this.manette.laisse(); }
      if (this.tv && this._appui(e)) return;
      if (e.metaKey || e.ctrlKey) return;
      const code = codeDe(e), c = MAP[code];
      if (c) { this.held.set(code, c); if (c === 'up' && !e.repeat) this.neuf = true; e.preventDefault(); }
      const a = ACTIONS[code] || (e.key === 'm' || e.key === 'M' ? 'mute' : null); // en AZERTY, la touche M a le code « Semicolon »
      if (a && !e.repeat) { if (this.onAction(a, e)) e.preventDefault(); }
      else if (!e.repeat && !c) this.onAction('key:' + code, e);
      else if (!e.repeat && c) this.onAction('nav:' + c, e);
    });
    target.addEventListener('keyup', (e) => { if (this.tv && this._relache(e)) return; this.held.delete(codeDe(e)); });
    target.addEventListener('blur', () => { this.clear(); this.tele.clear(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.clear(); this.tele.clear(); this.onAction('hidden'); } else this.onAction('visible'); });
  }
  // Changement d'écran : plus aucune commande active. Une touche encore enfoncée reste sans effet jusqu'à son prochain appui.
  clear() { this.held.clear(); for (const k in this.touch) this.touch[k] = 0; for (const p of this.tele.values()) p.mort = true; this.nitroFin = this.derFin = 0; }

  _appui(e) {
    const k = toucheTele(e); if (!k) return false; e.preventDefault(); const t = this.now(); this._purge(t); let p = this.tele.get(k);
    // appui déjà en cours : répétition automatique, ou rafale relâché/appuyé envoyée par certaines TV
    if (p && !(!e.repeat && !p.fin && t - p.vu > PERDU_APPUI)) {
      const rafale = p.fin > 0; p.fin = 0; p.rep++; p.vu = t; this.repete = true; if (SENS[k] && (rafale || e.repeat) && t - p.nav > 200) { p.nav = t; this.onAction('tele:' + k, e); } return true;
    }
    if (!p && e.repeat) { if (this.vole && this.vole.k === k) this.multi = true; else { this.tele.set(k, { t0: t, vu: t, fin: 0, rep: 1, nav: t, mort: true }); return true; } }
    // On suppose qu'une seule touche peut être tenue : un nouvel appui lâche la précédente, sauf si la TV prouve le contraire.
    if (!this.multi) for (const [a, q] of this.tele) { this._fin(a, q, t); this.tele.delete(a); this.vole = { k: a, par: k, t }; }
    this.tele.set(k, { t0: t, vu: t, fin: 0, rep: 0, nav: t, mort: false }); if (k === 'ch') { this.der0 = t; this.derFin = t + TEMPS.DERAPE; }
    this.onAction('tele:' + k, e); return true;
  }
  _relache(e) {
    const k = toucheTele(e); if (!k) return false; e.preventDefault(); const t = this.now(), p = this.tele.get(k);
    if (p) { if (!p.fin) p.fin = t + TEMPS.RELACHE; } else if (this.vole && this.vole.k === k && this.tele.has(this.vole.par) && t - this.vole.t > 250) this.multi = true;
    return true;
  }
  // Fin réelle d'un appui. Un appui bref sur OK donne une seconde de nitro, pour pouvoir tourner pendant ce temps.
  _fin(k, p, t) { if (k === 'ok' && !p.mort && (p.fin ? p.fin - TEMPS.RELACHE : t) - p.t0 < TEMPS.TAP) this.nitroFin = p.t0 + TEMPS.NITRO; }
  _purge(t) {
    for (const [k, p] of this.tele) if ((p.fin && t >= p.fin) || (!this.multi && !p.fin && p.rep > 0 && t - p.vu > TEMPS.PERDU)) { this._fin(k, p, t); this.tele.delete(k); } // second cas : relâché jamais reçu
  }
  // Écrit les commandes dans les entrées du véhicule.
  apply(out, grounded = true) {
    const s = this.state;
    s.up = s.down = s.left = s.right = s.hand = s.nitro = 0;
    for (const c of this.held.values()) s[c] = 1;
    for (const k in s) if (this.touch[k] || this.sim[k]) s[k] = 1;
    if (this.tv) this._tele(s, grounded);
    if (this.manette && this.manette.actif) { this.manette.pilote(out, grounded); return; }
    if (this.autoGas && grounded && !s.down) s.up = 1; // en l'air, le bouton GAZ sert au frontflip
    out.steer = s.right - s.left; out.throttle = this.neuf && !grounded ? 0 : s.up; this.neuf = false; out.brake = s.down; out.hand = s.hand; out.nitro = s.nitro; // en l'air, ↑ relâché puis pressé entre deux pas (ralenti) compte quand même pour le frontflip
  }
  _tele(s, grounded) {
    const t = this.now(); this._purge(t); for (const [k, p] of this.tele) if (!p.mort && CMD[k]) s[CMD[k]] = 1;
    if (t < this.nitroFin) s.nitro = 1;
    // CH puis ◀ ou ▶ : le dérapage (ou le 360° en l'air) dure tant que la direction reste tenue, sans dépasser DERAPE_MAX
    if (t < this.derFin) { s.hand = 1; if (s.left !== s.right) this.derFin = Math.max(this.derFin, Math.min(t + 150, this.der0 + TEMPS.DERAPE_MAX)); }
    if (!grounded && !this.vol) s.up = 0; // premier pas en l'air : gaz coupés, pour que ▲ déjà tenu déclenche le frontflip
    this.vol = !grounded;
  }
}
const PERDU_APPUI = 600;
