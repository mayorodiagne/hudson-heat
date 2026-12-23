// Manettes (Gamepad API), lues à chaque image. Le clavier, le tactile et la télécommande marchent toujours : le dernier appareil utilisé pilote.
import { stockage } from './stockage.js';

// Une commande est une liste de sources : 'b7' bouton 7 ; 'a0-' axe 0 vers le négatif ; 't5' axe 5 au repos à -1 (gâchette) ; 'c-', 'c+', 'd-', 'd+' croix directionnelle.
const DIR = { gauche: ['a0-', 'c-'], droite: ['a0+', 'c+'], haut: ['a1-', 'd-'], bas: ['a1+', 'd+'] };
const PLANS = {
  standard: { gaz: ['b7', 'b0'], frein: ['b6'], nitro: ['b2', 'b5'], derape: ['b1', 'b4'], replace: ['b3'], pause: ['b9'], select: ['b8'], ok: ['b0'], retour: ['b1'], gauche: ['a0-', 'b14'], droite: ['a0+', 'b15'], haut: ['a1-', 'b12'], bas: ['a1+', 'b13'] },
  android: { gaz: ['b9', 'b0'], frein: ['b8'], nitro: ['b3', 'b7'], derape: ['b1', 'b6'], replace: ['b4'], pause: ['b11'], select: ['b10'], ok: ['b0'], retour: ['b1'], ...DIR }, // numérotation Linux/Android : A B C X Y Z L1 R1 L2 R2 Select Start
  pc: { gaz: ['b7', 'b2'], frein: ['b6'], nitro: ['b3', 'b5'], derape: ['b1', 'b4'], replace: ['b0'], pause: ['b9'], select: ['b8'], ok: ['b2'], retour: ['b1'], ...DIR }, // vieux modèles USB à 12 boutons
};
export const ETAPES = [['gaz', 'le bouton pour ACCÉLÉRER'], ['frein', 'le bouton pour FREINER'], ['nitro', 'le bouton du NITRO'], ['derape', 'le bouton du DÉRAPAGE'], ['ok', 'le bouton pour VALIDER dans les menus'], ['pause', 'le bouton PAUSE'], ['gauche', 'la direction GAUCHE'], ['droite', 'la direction DROITE'], ['haut', 'la direction HAUT'], ['bas', 'la direction BAS']];
const OPPOSE = { droite: 'gauche', bas: 'haut' }, SENS = { gauche: 1, droite: 1, haut: 1, bas: 1 };

export class Manette {
  constructor() { this.idx = -1; this.id = ''; this.plan = null; this.type = ''; this.v = {}; this.on = {}; this.rep = {}; this.actif = false; this.bordT = -1e9; this.onAppui = () => {}; this.onActif = () => {}; this.onBranche = () => {}; this.onPerdue = () => {}; this.reglage = null; this.vol = false; }

  static liste() { try { return navigator.getGamepads ? [...navigator.getGamepads()].filter((g) => g && g.connected !== false) : []; } catch { return []; } } // l'accès peut être refusé
  // La manette suivie : celle qu'on touche, sinon la dernière, sinon la première.
  _choisie() { const L = Manette.liste(); return L.find((g) => g.index !== this.idx && g.buttons.some((b) => b.pressed)) || L.find((g) => g.index === this.idx) || L[0] || null; }
  _croix(g, vertical) {
    const a = g.axes; if (a.length === 10) { const n = Math.round((a[9] + 1) * 3.5); if (n < 0 || n > 7) return 0; const r = (n * Math.PI) / 4; return Math.round(vertical ? -Math.cos(r) : Math.sin(r)); } // une seule valeur pour les huit directions
    return a.length >= 8 ? a[vertical ? 7 : 6] : 0;
  }
  _source(g, s) {
    const n = Number(s.slice(1).replace(/[+-]$/, '')), signe = s.endsWith('-') ? -1 : 1; if (s[0] === 'b') { const b = g.buttons[n]; return !b ? 0 : b.value > 0 ? b.value : b.pressed ? 1 : 0; } // « pressed » devient vrai dès 12 % de course : seule la valeur dit combien la gâchette est enfoncée
    if (s[0] === 'c' || s[0] === 'd') return Math.max(0, signe * this._croix(g, s[0] === 'd')); const x = g.axes[n] || 0; return s[0] === 't' ? Math.max(0, (x + 1) / 2) : Math.max(0, signe * x);
  }
  _val(g, k) { let m = 0; for (const s of this.plan[k] || []) m = Math.max(m, this._source(g, s)); return m; }
  _origine(g) { this.type = g.mapping === 'standard' ? 'standard' : g.buttons.length >= 15 ? 'android' : 'pc'; return PLANS[this.type]; }
  _suit(g) {
    this.idx = g.index; this.id = g.id; this.plan = this._origine(g); this.v = {}; this.on = {}; try { const p = JSON.parse(stockage.get('manette') || 'null'); if (p && p.id === g.id.slice(0, 60)) { this.plan = { ...this.plan, ...p.plan }; this.type = 'réglage perso'; } } catch { /* réglage illisible : on garde l'origine */ }
  }

  // À appeler à chaque image, même en pause. t en ms.
  update(t) {
    const g = this._choisie(); if (!g) { if (this.idx >= 0) { const a = this.actif; this.idx = -1; this.v = {}; this.on = {}; this.actif = false; this.reglage = null; this.onPerdue(a); } return; }
    if (g.index !== this.idx || g.id !== this.id) { this._suit(g); this.onBranche(g); }
    if (this.reglage) { if (this._bouge(g)) this.bordT = t; this._apprend(g); return; }
    for (const k in this.plan) {
      const x = (this.v[k] = this._val(g, k)), on = this.on[k] ? x > 0.35 : x > 0.55; // deux seuils : pas de tremblement autour d'une valeur
      if (on === !!this.on[k]) { if (on && SENS[k] && t > this.rep[k]) { this.rep[k] = t + 190; this.onAppui(k, true); } continue; }
      this.on[k] = on; this.bordT = t; if (!on) continue; this.rep[k] = t + 420; if (!this.actif) { this.actif = true; this.onActif(true); } this.onAppui(k, false);
    }
  }
  prend() { if (!this.actif) { this.actif = true; this.onActif(true); } }
  // Le clavier ou la télécommande reprend la main.
  laisse() { if (this.actif) { this.actif = false; this.onActif(false); } }
  // Certaines TV envoient aussi une touche de télécommande quand on appuie sur la manette : cette copie doit être ignorée.
  double(k, t) { if (this.idx < 0 || !k) return false; if (t - this.bordT < 150) return true; const g = this._choisie(), n = k === 'lecture' || k === 'menu' ? 'pause' : k; if (g && this.reglage) return this._bouge(g); return !!g && !!this.plan[n] && this._val(g, n) > 0.55; }

  // Commandes de la moto. Au sol : stick, gâchettes, boutons. En l'air : stick haut/bas pour les figures, la gâchette des gaz est ignorée.
  pilote(out, sol) {
    const v = this.v, d = (v.droite || 0) - (v.gauche || 0), a = Math.abs(d); out.steer = a < 0.16 ? 0 : Math.sign(d) * Math.min(1, Math.pow((a - 0.16) / 0.76, 1.25)); out.hand = v.derape > 0.4 ? 1 : 0; out.nitro = v.nitro > 0.4 ? 1 : 0;
    if (sol) { out.throttle = v.gaz > 0.12 ? Math.min(1, v.gaz * 1.1) : 0; out.brake = v.frein > 0.12 ? Math.min(1, v.frein * 1.1) : 0; } else { out.throttle = this.vol && v.haut > 0.6 && a < 0.8 ? 1 : 0; out.brake = v.bas > 0.6 && a < 0.8 ? 1 : 0; }
    this.vol = !sol;
  }

  // ---------- réglage des boutons, un par un ----------
  regler(fini) { const g = this._choisie(); if (!g) return false; this.reglage = { i: 0, repos: [...g.axes], plan: {}, libre: false, fini }; return true; }
  _bouge(g) { const r = this.reglage.repos; return g.buttons.some((b) => b.pressed || b.value > 0.6) || g.axes.some((x, i) => Math.abs(x - (r[i] ?? 0)) > 0.6); }
  etape() { return this.reglage ? ETAPES[this.reglage.i][1] : ''; }
  origine() { stockage.suppr('manette'); const g = this._choisie(); if (g) this._suit(g); }
  _apprend(g) {
    const R = this.reglage, bouge = g.axes.findIndex((x, i) => Math.abs(x - (R.repos[i] ?? 0)) > 0.6), b = g.buttons.findIndex((q) => q.pressed || q.value > 0.6); if (b < 0 && bouge < 0) { R.libre = true; return; } if (!R.libre) return; R.libre = false;
    const nom = ETAPES[R.i][0], repos = R.repos[bouge] ?? 0, s = b >= 0 ? 'b' + b : g.axes.length === 10 && bouge === 9 ? { gauche: 'c-', droite: 'c+', haut: 'd-', bas: 'd+' }[nom] || 'd-' : repos < -0.6 ? 't' + bouge : 'a' + bouge + (g.axes[bouge] > repos ? '+' : '-'); R.plan[nom] = [s]; if (nom === 'derape') R.plan.retour = [s];
    for (R.i++; R.i < ETAPES.length; R.i++) { const o = OPPOSE[ETAPES[R.i][0]], x = o && R.plan[o][0]; if (!x || !/^[acd].*[+-]$/.test(x)) break; R.plan[ETAPES[R.i][0]] = [x.slice(0, -1) + (x.endsWith('-') ? '+' : '-')]; } // un axe donne aussi la direction opposée
    if (R.i < ETAPES.length) return; stockage.set('manette', JSON.stringify({ id: g.id.slice(0, 60), plan: R.plan })); this.reglage = null; this._suit(g); for (const k in this.plan) this.on[k] = true; R.fini();
  }
  // Texte brut pour le diagnostic.
  brut() { const g = this._choisie(); if (!g) return null; return { nom: g.id, type: this.type || g.mapping || 'inconnu', boutons: g.buttons.map((b, i) => (b.pressed || b.value > 0.3 ? i : -1)).filter((i) => i >= 0), nb: g.buttons.length, axes: g.axes.map((x) => x.toFixed(1)) }; }
}
