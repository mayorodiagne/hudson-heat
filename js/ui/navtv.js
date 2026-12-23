// Navigation des écrans à la télécommande : flèches, OK et Retour. Un seul élément est entouré à la fois.
const fl = (d) => `<svg class="fl" viewBox="0 0 20 20" aria-hidden="true"><path transform="rotate(${{ haut: 0, droite: 90, bas: 180, gauche: 270 }[d]} 10 10)" d="M10 3 18 16H2Z"/></svg>`;
const k = (h) => `<kbd>${h}</kbd>`, GD = k(fl('gauche') + fl('droite'));
export const AIDE_TV = [[GD, 'Tourner'], [k('OK'), 'Nitro'], [`${k('CH')} puis ${GD}`, 'Dérapage'], [k(fl('bas')), 'Freiner'], [`En l’air ${k(fl('bas'))}`, 'Backflip'], [`En l’air ${k(fl('haut'))}`, 'Frontflip'], [`En l’air ${k('CH')} puis ${GD}`, '360°'], [k('Retour'), 'Pause']];
export const AIDE_MANETTE = [[k('Stick'), 'Tourner'], [k('R2'), 'Accélérer'], [k('L2'), 'Freiner'], [k('X'), 'Nitro'], [k('B'), 'Dérapage'], [k('Y'), 'Se replacer'], [k('Start'), 'Pause'], [`En l’air ${k('Stick ' + fl('bas'))}`, 'Backflip'], [`En l’air ${k('Stick ' + fl('haut'))}`, 'Frontflip'], [`En l’air ${k('B')} + ${k('Stick')}`, '360°']];
const COMMANDES = [['gauche', '◀'], ['droite', '▶'], ['haut', '▲'], ['bas', '▼'], ['gaz', 'Accélérer'], ['frein', 'Freiner'], ['nitro', 'Nitro'], ['derape', 'Dérapage'], ['replace', 'Se replacer'], ['pause', 'Pause'], ['ok', 'Valider'], ['retour', 'Retour']];
const GUIDE = { manette: `${k(fl('gauche') + fl('droite'))} Choisir ${k('OK')} Valider ${k('Retour')} Pause`, title: `${k(fl('gauche') + fl('droite') + fl('haut') + fl('bas'))} Choisir ${k('OK')} Jouer ${k('Retour')} Quitter`, son: `${k(fl('haut') + fl('bas'))} Choisir ${k('OK')} Écouter, puis garder ${k('Retour')} Pause`, pause: `${k(fl('haut') + fl('bas'))} Choisir ${k('OK')} Valider ${k('Retour')} Menu principal`, end: `${k(fl('gauche') + fl('droite') + fl('haut') + fl('bas'))} Choisir ${k('OK')} Valider ${k('Retour')} Menu` };

export class NavTV {
  constructor(app) {
    this.app = app; this.hud = app.hud; this.ecranNom = 'title'; this.l = 0; this.b = 0; this.fin = 0; const E = this.hud.el;
    // le choix du parcours passe sous les modes, sur sa propre ligne
    this.parcours = document.createElement('div'); this.parcours.id = 'ligne-parcours'; this.parcours.innerHTML = '<span class="lbl">Parcours</span>'; this.parcours.append(E.courses); E.cards.after(this.parcours);
    const r = document.createElement('button'); r.dataset.act = 'replace'; r.textContent = 'Se replacer sur la route'; E.pause.querySelector('[data-act="restart"]').after(r);
    const outils = (this.outils = document.createElement('div')); outils.className = 'btns row'; E.pause.querySelector('.btns').after(outils); outils.append(E.pause.querySelector('[data-act="mute"]')); const ai = E.pause.querySelector('[data-act="aide"]'); for (const [act, x] of [['son', 'Tester le son'], ['manette', 'Manette']]) { const o = document.createElement('button'); o.dataset.act = act; o.textContent = x; outils.append(o); } outils.append(ai);
    const S = (E.son = document.createElement('section')); S.id = 'son'; S.className = 'screen hidden'; S.innerHTML = '<h2 class="neon">TEST DU SON</h2><p>Montez le volume de la TV, puis essayez chaque sortie avec OK.<br>Quand vous entendez la mélodie, appuyez encore sur OK pour garder cette sortie.</p><div class="btns"></div><p class="etat"></p><p class="petit">Si vous n’entendez que la 3, ou aucune, prenez cet écran en photo juste après l’essai.</p>'; E.pause.after(S);
    for (const [n, x] of [[1, 'Sortie directe'], [2, 'Sortie par le lecteur'], [3, 'Lecteur simple']]) { const b = document.createElement('button'); b.dataset.sortie = n; b.innerHTML = `<span>${n} · ${x}</span><i></i>`; b.addEventListener('click', () => this.sortie(n)); S.querySelector('.btns').append(b); }
    const M = (E.manette = document.createElement('section')); M.id = 'manette'; M.className = 'screen hidden'; M.innerHTML = '<h2 class="neon">MANETTE</h2><p class="qui"></p><div class="cmd"></div><p class="etat"></p><div class="btns row"><button data-m="regler">Régler les boutons</button><button data-m="origine">Réglage d’origine</button></div><p class="petit">Sur cet écran, naviguez avec la télécommande. Appuyez sur les boutons de la manette : leur nom s’allume.</p>'; S.after(M);
    for (const [c, x] of COMMANDES) { const e = document.createElement('span'); e.dataset.c = c; e.textContent = x; M.querySelector('.cmd').append(e); }
    M.querySelector('[data-m="regler"]').addEventListener('click', () => { if (!this.app.manette.regler(() => this.dit('Réglage enregistré pour cette manette.'))) this.dit('Aucune manette vue : appuyez d’abord sur un de ses boutons.'); }); M.querySelector('[data-m="origine"]').addEventListener('click', () => { this.app.manette.origine(); this.dit('Réglage d’origine rétabli.'); });
    for (const n in GUIDE) { const d = document.createElement('div'); d.className = 'guide'; d.innerHTML = GUIDE[n]; (n === 'end' ? E.end.querySelector('.panel') : E[n]).append(d); }
    const show = this.hud.show.bind(this.hud); this.hud.show = (n) => { show(n); this.ecran(n); };
  }
  // Lignes de l'écran courant : éléments, position actuelle, et ce que font ◀ ▶.
  lignes() {
    const h = this.hud, E = h.el, niv = (s) => ({ els: [...s.querySelectorAll('.niveaux button')], i: h.niveau - 1, va: (i) => h.setNiveau(i + 1) });
    if (this.ecranNom === 'title') { const L = [{ els: [...E.cards.children], i: h.sel, va: (i) => h.select(i), tourne: true }]; if (h.mode === 'duel') L.push({ els: [...E.courses.children], i: h.course, va: (i) => h.setCourse(i) }); L.push(niv(E.title), { els: [document.getElementById('b-ecole')], i: 0 }); return L; }
    if (this.ecranNom === 'pause') return [...[...E.pause.querySelector('.btns').children].filter((e) => getComputedStyle(e).display !== 'none').map((e) => ({ els: [e], i: 0 })), { els: [...this.outils.children], i: this.b, va: (i) => { this.b = i; } }];
    if (this.ecranNom === 'manette') return [{ els: [...E.manette.querySelectorAll('.btns button')], i: this.b, va: (i) => { this.b = i; } }];
    if (this.ecranNom === 'son') return [...E.son.querySelectorAll('.btns button')].map((e) => ({ els: [e], i: 0 }));
    if (this.ecranNom === 'end') { const els = [...E.end.querySelectorAll('.btns button')]; const r = { els, i: this.b, va: (i) => { this.b = i; } }; return E.end.classList.contains('ecole') ? [r] : [niv(E.end), r]; }
    return [];
  }
  ecran(n) { const av = this.ecranNom; this.ecranNom = n; this.b = n === 'pause' ? { son: 1, manette: 2 }[av] || 0 : n === 'end' && this.hud.el.end.classList.contains('ecole') ? 1 : 0; this.l = n === 'end' ? 1 : n === 'pause' && this.b ? 4 : 0; if (av === 'manette') this.app.manette.reglage = null; if (n === 'son' || av === 'son') { const A = this.app.audio; A.fini(); if (A.ctx) A.music.gain.setTargetAtTime(n === 'son' ? 0 : n === 'pause' ? 0.2 : 0.5, A.ctx.currentTime, 0.05); this.ecoute = 0; this.etiquettes(); } if (n === 'end') this.fin = this.app.input.now(); this.dessine(); }
  dessine() {
    for (const e of document.querySelectorAll('.foc')) e.classList.remove('foc'); this.parcours.classList.toggle('actif', this.hud.mode === 'duel');
    const L = this.lignes(); if (!L.length) return; this.l = Math.min(this.l, L.length - 1); const x = L[this.l]; x.els[x.i].classList.add('foc');
  }
  // Renvoie true si la touche a été utilisée.
  touche(t) {
    const a = this.app, L = this.lignes(), jeu = a.screen === 'play' && !a.paused;
    if (jeu) { if (t === 'retour' || t === 'lecture' || t === 'menu') a.pause(true); else if (t === 'guide') a.game.manualRespawn(); return true; }
    if (a.screen === 'end' && a.input.now() - this.fin < 700) return true; // OK servait au nitro juste avant l'arrivée : on évite de relancer sans le vouloir
    if (t === 'retour' && (this.ecranNom === 'son' || this.ecranNom === 'manette')) { this.hud.show('pause'); return true; }
    if (t === 'retour') { if (a.screen === 'title') this.quitter(); else a.menu(); return true; }
    if (a.paused && (t === 'lecture' || t === 'menu')) { a.pause(false); return true; }
    if (t === 'haut' || t === 'bas') { const l = Math.min(L.length - 1, Math.max(0, this.l + (t === 'haut' ? -1 : 1))); if (l !== this.l) { this.l = l; a.audio.ui(); } this.dessine(); return true; }
    if (t === 'gauche' || t === 'droite') { const x = L[this.l], n = x.els.length, d = t === 'gauche' ? -1 : 1, i = x.tourne ? (x.i + d + n) % n : Math.min(n - 1, Math.max(0, x.i + d)); if (x.va && i !== x.i) { x.va(i); a.audio.ui(); } this.dessine(); return true; }
    if (t === 'ok') { if (a.screen === 'title') a.launch(L[this.l].els[0].id === 'b-ecole' ? 'ecole' : this.hud.mode); else if (a.screen === 'end' && L.length > 1 && this.l === 0) a.restart(); else L[this.l].els[L[this.l].i].click(); return true; }
    return true;
  }
  // Écran « Test du son » : premier OK, on écoute ; second OK sur la même ligne, on garde.
  sortie(n) {
    const A = this.app.audio; if (this.ecoute === n && n < 3) { A.fini(); if (A.muted) this.app.mute(); A.change(n); if (A.ctx) A.music.gain.value = 0.2; this.ecoute = 0; this.dit('Sortie gardée. Le jeu utilise maintenant la sortie ' + n + '.'); } else { A.essaie(n); this.ecoute = n; } this.etiquettes();
  }
  etiquettes() { for (const b of this.hud.el.son.querySelectorAll('[data-sortie]')) { const n = Number(b.dataset.sortie); b.lastChild.textContent = this.ecoute === n ? (n < 3 ? 'Entendu ? OK : garder' : 'Essai en cours') : this.app.audio.sortie === n ? 'utilisée par le jeu' : ''; } }
  dit(x, ms) { this.app.annonce(x, ms); }
  // Écran « Manette » : ce que le navigateur voit, en direct.
  ecranManette() {
    const m = this.app.manette, b = m.brut(), E = this.hud.el.manette, d = this.app.input.dernier, q = (s, x) => { const e = E.querySelector(s); if (e.textContent !== x) e.textContent = x; };
    q('.qui', m.reglage ? `Étape ${m.reglage.i + 1} sur 10 : appuyez sur ${m.etape()}` : b ? 'Manette vue. Essayez chaque bouton.' : 'Aucune manette vue par la TV. Reliez-la, puis appuyez sur un de ses boutons.'); E.classList.toggle('regle', !!m.reglage);
    for (const e of E.querySelectorAll('[data-c]')) e.classList.toggle('on', !!b && !m.reglage && (m.v[e.dataset.c] || 0) > 0.5);
    q('.etat', (b ? `${b.nom.slice(0, 48)} · ${b.type} · ${b.nb} boutons · pressés : ${b.boutons.join(', ') || 'aucun'} · axes : ${b.axes.join(' ')}` : 'Manettes : 0') + (d ? ` · touche : ${d.code} (${d.nom || 'inconnue'})` : ''));
  }
  // À chaque image : état du son sur l'écran de test, et avertissement si une partie se joue sans son.
  veille() {
    const a = this.app, t = performance.now(); if (t - (this.vt || 0) < (this.ecranNom === 'manette' ? 60 : 300)) return; this.vt = t; if (this.ecranNom === 'manette') { this.ecranManette(); return; }
    if (this.ecranNom === 'son') { const e = a.audio.etat(), av = e.horloge > (this.vh || 0); this.vh = e.horloge; this.pic = Math.max(e.niveau, (this.pic || 0) * 0.7); this.hud.el.son.querySelector('.etat').textContent = `Moteur : ${e.moteur}${e.moteur === 'running' && !av ? ' mais figé' : ''} · niveau émis : ${this.pic.toFixed(2)} · lecteur : ${e.lecteur} · ${e.hz} Hz · son du jeu : ${e.muet ? 'COUPÉ' : 'activé'} · page cachée : ${e.cachee ? 'oui' : 'non'}`; return; }
    if (a.screen !== 'play' || a.paused || a.game.time < 3 || this.averti) return; const A = a.audio;
    if (A.muted) { this.averti = true; this.dit('Le son est coupé. Pour l’activer : Retour, puis « Activer le son ».', 6000); } else if (!A.ctx || A.ctx.state !== 'running') { this.averti = true; this.dit('La TV bloque le son. Retour, puis « Tester le son ».', 6000); }
  }
  quitter() { window.close(); setTimeout(() => this.dit('Pour quitter le jeu, appuyez sur la touche Accueil de la télécommande.'), 500); }
}
