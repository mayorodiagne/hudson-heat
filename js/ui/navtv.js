// Navigation des écrans à la télécommande : flèches, OK et Retour. Un seul élément est entouré à la fois.
const fl = (d) => `<svg class="fl" viewBox="0 0 20 20" aria-hidden="true"><path transform="rotate(${{ haut: 0, droite: 90, bas: 180, gauche: 270 }[d]} 10 10)" d="M10 3 18 16H2Z"/></svg>`;
const k = (h) => `<kbd>${h}</kbd>`, GD = k(fl('gauche') + fl('droite'));
export const AIDE_TV = [[GD, 'Tourner'], [k('OK'), 'Nitro'], [`${k('CH')} puis ${GD}`, 'Dérapage'], [k(fl('bas')), 'Freiner'], [`En l’air ${k(fl('bas'))}`, 'Backflip'], [`En l’air ${k(fl('haut'))}`, 'Frontflip'], [`En l’air ${k('CH')} puis ${GD}`, '360°'], [k('Retour'), 'Pause']];
const GUIDE = { title: `${k(fl('gauche') + fl('droite') + fl('haut') + fl('bas'))} Choisir ${k('OK')} Jouer ${k('Retour')} Quitter`, pause: `${k(fl('haut') + fl('bas'))} Choisir ${k('OK')} Valider ${k('Retour')} Menu principal`, end: `${k(fl('gauche') + fl('droite') + fl('haut') + fl('bas'))} Choisir ${k('OK')} Valider ${k('Retour')} Menu` };

export class NavTV {
  constructor(app) {
    this.app = app; this.hud = app.hud; this.ecranNom = 'title'; this.l = 0; this.b = 0; this.fin = 0; const E = this.hud.el;
    // le choix du parcours passe sous les modes, sur sa propre ligne
    this.parcours = document.createElement('div'); this.parcours.id = 'ligne-parcours'; this.parcours.innerHTML = '<span class="lbl">Parcours</span>'; this.parcours.append(E.courses); E.cards.after(this.parcours);
    const r = document.createElement('button'); r.dataset.act = 'replace'; r.textContent = 'Se replacer sur la route'; E.pause.querySelector('[data-act="restart"]').after(r);
    for (const n in GUIDE) { const d = document.createElement('div'); d.className = 'guide'; d.innerHTML = GUIDE[n]; (n === 'end' ? E.end.querySelector('.panel') : E[n]).append(d); }
    this.info = document.createElement('div'); this.info.id = 'tv-info'; this.info.className = 'hidden'; document.body.append(this.info);
    const show = this.hud.show.bind(this.hud); this.hud.show = (n) => { show(n); this.ecran(n); };
  }
  // Lignes de l'écran courant : éléments, position actuelle, et ce que font ◀ ▶.
  lignes() {
    const h = this.hud, E = h.el, niv = (s) => ({ els: [...s.querySelectorAll('.niveaux button')], i: h.niveau - 1, va: (i) => h.setNiveau(i + 1) });
    if (this.ecranNom === 'title') { const L = [{ els: [...E.cards.children], i: h.sel, va: (i) => h.select(i), tourne: true }]; if (h.mode === 'duel') L.push({ els: [...E.courses.children], i: h.course, va: (i) => h.setCourse(i) }); L.push(niv(E.title)); return L; }
    if (this.ecranNom === 'pause') return [...E.pause.querySelectorAll('.btns button')].map((e) => ({ els: [e], i: 0 }));
    if (this.ecranNom === 'end') { const els = [...E.end.querySelectorAll('.btns button')]; return [niv(E.end), { els, i: this.b, va: (i) => { this.b = i; } }]; }
    return [];
  }
  ecran(n) { this.ecranNom = n; this.b = 0; this.l = n === 'end' ? 1 : 0; if (n === 'end') this.fin = this.app.input.now(); this.dessine(); }
  dessine() {
    for (const e of document.querySelectorAll('.foc')) e.classList.remove('foc'); this.parcours.classList.toggle('actif', this.hud.mode === 'duel');
    const L = this.lignes(); if (!L.length) return; this.l = Math.min(this.l, L.length - 1); const x = L[this.l]; x.els[x.i].classList.add('foc');
  }
  // Renvoie true si la touche a été utilisée.
  touche(t) {
    const a = this.app, L = this.lignes(), jeu = a.screen === 'play' && !a.paused;
    if (jeu) { if (t === 'retour' || t === 'lecture' || t === 'menu') a.pause(true); else if (t === 'guide') a.game.manualRespawn(); return true; }
    if (a.screen === 'end' && a.input.now() - this.fin < 700) return true; // OK servait au nitro juste avant l'arrivée : on évite de relancer sans le vouloir
    if (t === 'retour') { if (a.screen === 'title') this.quitter(); else a.menu(); return true; }
    if (a.paused && (t === 'lecture' || t === 'menu')) { a.pause(false); return true; }
    if (t === 'haut' || t === 'bas') { const l = Math.min(L.length - 1, Math.max(0, this.l + (t === 'haut' ? -1 : 1))); if (l !== this.l) { this.l = l; a.audio.ui(); } this.dessine(); return true; }
    if (t === 'gauche' || t === 'droite') { const x = L[this.l], n = x.els.length, d = t === 'gauche' ? -1 : 1, i = x.tourne ? (x.i + d + n) % n : Math.min(n - 1, Math.max(0, x.i + d)); if (x.va && i !== x.i) { x.va(i); a.audio.ui(); } this.dessine(); return true; }
    if (t === 'ok') { if (a.screen === 'title') a.launch(this.hud.mode); else if (a.screen === 'end' && this.l === 0) a.restart(); else L[this.l].els[L[this.l].i].click(); return true; }
    return true;
  }
  quitter() { window.close(); setTimeout(() => { this.info.textContent = 'Pour quitter le jeu, appuyez sur la touche Accueil de la télécommande.'; this.info.classList.remove('hidden'); clearTimeout(this.it); this.it = setTimeout(() => this.info.classList.add('hidden'), 5000); }, 500); }
}
