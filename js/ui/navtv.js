// Navigation des écrans à la télécommande : flèches, OK et Retour. Un seul élément est entouré à la fois.
const fl = (d) => `<svg class="fl" viewBox="0 0 20 20" aria-hidden="true"><path transform="rotate(${{ haut: 0, droite: 90, bas: 180, gauche: 270 }[d]} 10 10)" d="M10 3 18 16H2Z"/></svg>`;
const k = (h) => `<kbd>${h}</kbd>`, GD = k(fl('gauche') + fl('droite'));
export const AIDE_TV = [[GD, 'Tourner'], [k('OK'), 'Nitro'], [`${k('CH')} puis ${GD}`, 'Dérapage'], [k(fl('bas')), 'Freiner'], [`En l’air ${k(fl('bas'))}`, 'Backflip'], [`En l’air ${k(fl('haut'))}`, 'Frontflip'], [`En l’air ${k('CH')} puis ${GD}`, '360°'], [k('Retour'), 'Pause']];
const GUIDE = { title: `${k(fl('gauche') + fl('droite') + fl('haut') + fl('bas'))} Choisir ${k('OK')} Jouer ${k('Retour')} Quitter`, son: `${k(fl('haut') + fl('bas'))} Choisir ${k('OK')} Écouter, puis garder ${k('Retour')} Pause`, pause: `${k(fl('haut') + fl('bas'))} Choisir ${k('OK')} Valider ${k('Retour')} Menu principal`, end: `${k(fl('gauche') + fl('droite') + fl('haut') + fl('bas'))} Choisir ${k('OK')} Valider ${k('Retour')} Menu` };

export class NavTV {
  constructor(app) {
    this.app = app; this.hud = app.hud; this.ecranNom = 'title'; this.l = 0; this.b = 0; this.fin = 0; const E = this.hud.el;
    // le choix du parcours passe sous les modes, sur sa propre ligne
    this.parcours = document.createElement('div'); this.parcours.id = 'ligne-parcours'; this.parcours.innerHTML = '<span class="lbl">Parcours</span>'; this.parcours.append(E.courses); E.cards.after(this.parcours);
    const r = document.createElement('button'); r.dataset.act = 'replace'; r.textContent = 'Se replacer sur la route'; E.pause.querySelector('[data-act="restart"]').after(r);
    const o = document.createElement('button'); o.dataset.act = 'son'; o.textContent = 'Tester le son'; E.pause.querySelector('[data-act="mute"]').after(o);
    const S = (E.son = document.createElement('section')); S.id = 'son'; S.className = 'screen hidden'; S.innerHTML = '<h2 class="neon">TEST DU SON</h2><p>Montez le volume de la TV, puis essayez chaque sortie avec OK.<br>Quand vous entendez la mélodie, appuyez encore sur OK pour garder cette sortie.</p><div class="btns"></div><p class="etat"></p><p class="petit">Si vous n’entendez que la 3, ou aucune, prenez cet écran en photo juste après l’essai.</p>'; E.pause.after(S);
    for (const [n, x] of [[1, 'Sortie directe'], [2, 'Sortie par le lecteur'], [3, 'Lecteur simple']]) { const b = document.createElement('button'); b.dataset.sortie = n; b.innerHTML = `<span>${n} · ${x}</span><i></i>`; b.addEventListener('click', () => this.sortie(n)); S.querySelector('.btns').append(b); }
    for (const n in GUIDE) { const d = document.createElement('div'); d.className = 'guide'; d.innerHTML = GUIDE[n]; (n === 'end' ? E.end.querySelector('.panel') : E[n]).append(d); }
    this.info = document.createElement('div'); this.info.id = 'tv-info'; this.info.className = 'hidden'; document.body.append(this.info);
    const show = this.hud.show.bind(this.hud); this.hud.show = (n) => { show(n); this.ecran(n); };
  }
  // Lignes de l'écran courant : éléments, position actuelle, et ce que font ◀ ▶.
  lignes() {
    const h = this.hud, E = h.el, niv = (s) => ({ els: [...s.querySelectorAll('.niveaux button')], i: h.niveau - 1, va: (i) => h.setNiveau(i + 1) });
    if (this.ecranNom === 'title') { const L = [{ els: [...E.cards.children], i: h.sel, va: (i) => h.select(i), tourne: true }]; if (h.mode === 'duel') L.push({ els: [...E.courses.children], i: h.course, va: (i) => h.setCourse(i) }); L.push(niv(E.title)); return L; }
    if (this.ecranNom === 'pause') return [...E.pause.querySelectorAll('.btns button')].map((e) => ({ els: [e], i: 0 }));
    if (this.ecranNom === 'son') return [...E.son.querySelectorAll('.btns button')].map((e) => ({ els: [e], i: 0 }));
    if (this.ecranNom === 'end') { const els = [...E.end.querySelectorAll('.btns button')]; return [niv(E.end), { els, i: this.b, va: (i) => { this.b = i; } }]; }
    return [];
  }
  ecran(n) { const av = this.ecranNom; this.ecranNom = n; this.b = 0; this.l = n === 'end' ? 1 : n === 'pause' && av === 'son' ? 5 : 0; if (n === 'son' || av === 'son') { const A = this.app.audio; A.fini(); if (A.ctx) A.music.gain.setTargetAtTime(n === 'son' ? 0 : n === 'pause' ? 0.2 : 0.5, A.ctx.currentTime, 0.05); this.ecoute = 0; this.etiquettes(); } if (n === 'end') this.fin = this.app.input.now(); this.dessine(); }
  dessine() {
    for (const e of document.querySelectorAll('.foc')) e.classList.remove('foc'); this.parcours.classList.toggle('actif', this.hud.mode === 'duel');
    const L = this.lignes(); if (!L.length) return; this.l = Math.min(this.l, L.length - 1); const x = L[this.l]; x.els[x.i].classList.add('foc');
  }
  // Renvoie true si la touche a été utilisée.
  touche(t) {
    const a = this.app, L = this.lignes(), jeu = a.screen === 'play' && !a.paused;
    if (jeu) { if (t === 'retour' || t === 'lecture' || t === 'menu') a.pause(true); else if (t === 'guide') a.game.manualRespawn(); return true; }
    if (a.screen === 'end' && a.input.now() - this.fin < 700) return true; // OK servait au nitro juste avant l'arrivée : on évite de relancer sans le vouloir
    if (t === 'retour' && this.ecranNom === 'son') { this.hud.show('pause'); return true; }
    if (t === 'retour') { if (a.screen === 'title') this.quitter(); else a.menu(); return true; }
    if (a.paused && (t === 'lecture' || t === 'menu')) { a.pause(false); return true; }
    if (t === 'haut' || t === 'bas') { const l = Math.min(L.length - 1, Math.max(0, this.l + (t === 'haut' ? -1 : 1))); if (l !== this.l) { this.l = l; a.audio.ui(); } this.dessine(); return true; }
    if (t === 'gauche' || t === 'droite') { const x = L[this.l], n = x.els.length, d = t === 'gauche' ? -1 : 1, i = x.tourne ? (x.i + d + n) % n : Math.min(n - 1, Math.max(0, x.i + d)); if (x.va && i !== x.i) { x.va(i); a.audio.ui(); } this.dessine(); return true; }
    if (t === 'ok') { if (a.screen === 'title') a.launch(this.hud.mode); else if (a.screen === 'end' && this.l === 0) a.restart(); else L[this.l].els[L[this.l].i].click(); return true; }
    return true;
  }
  // Écran « Test du son » : premier OK, on écoute ; second OK sur la même ligne, on garde.
  sortie(n) {
    const A = this.app.audio; if (this.ecoute === n && n < 3) { A.fini(); if (A.muted) this.app.mute(); A.change(n); if (A.ctx) A.music.gain.value = 0.2; this.ecoute = 0; this.dit('Sortie gardée. Le jeu utilise maintenant la sortie ' + n + '.'); } else { A.essaie(n); this.ecoute = n; } this.etiquettes();
  }
  etiquettes() { for (const b of this.hud.el.son.querySelectorAll('[data-sortie]')) { const n = Number(b.dataset.sortie); b.lastChild.textContent = this.ecoute === n ? (n < 3 ? 'Entendu ? OK : garder' : 'Essai en cours') : this.app.audio.sortie === n ? 'utilisée par le jeu' : ''; } }
  dit(x, ms = 5000) { this.info.textContent = x; this.info.classList.remove('hidden'); clearTimeout(this.it); this.it = setTimeout(() => this.info.classList.add('hidden'), ms); }
  // À chaque image : état du son sur l'écran de test, et avertissement si une partie se joue sans son.
  veille() {
    const a = this.app, t = performance.now(); if (t - (this.vt || 0) < 300) return; this.vt = t;
    if (this.ecranNom === 'son') { const e = a.audio.etat(), av = e.horloge > (this.vh || 0); this.vh = e.horloge; this.pic = Math.max(e.niveau, (this.pic || 0) * 0.7); this.hud.el.son.querySelector('.etat').textContent = `Moteur : ${e.moteur}${e.moteur === 'running' && !av ? ' mais figé' : ''} · niveau émis : ${this.pic.toFixed(2)} · lecteur : ${e.lecteur} · ${e.hz} Hz · son du jeu : ${e.muet ? 'COUPÉ' : 'activé'} · page cachée : ${e.cachee ? 'oui' : 'non'}`; return; }
    if (a.screen !== 'play' || a.paused || a.game.time < 3 || this.averti) return; const A = a.audio;
    if (A.muted) { this.averti = true; this.dit('Le son est coupé. Pour l’activer : Retour, puis « Activer le son ».', 6000); } else if (!A.ctx || A.ctx.state !== 'running') { this.averti = true; this.dit('La TV bloque le son. Retour, puis « Tester le son ».', 6000); }
  }
  quitter() { window.close(); setTimeout(() => this.dit('Pour quitter le jeu, appuyez sur la touche Accueil de la télécommande.'), 500); }
}
