// Panneau de l'entraînement : la consigne pour l'appareil utilisé et, à la manette, le dessin avec le bouton à presser allumé.
const k = (t) => `<kbd>${t}</kbd>`, FL = { h: 0, d: 90, b: 180, g: 270 };
const fleche = (d, x, y) => `<path data-z="s${d}" class="fg" transform="translate(${x} ${y}) rotate(${FL[d]})" d="M0-8 9 7H-9Z"/>`;
// Schéma générique d'une manette à deux sticks.
export const MANETTE_SVG = `<svg viewBox="0 0 320 206" aria-hidden="true">
<g class="bt"><rect data-z="L2" x="42" y="4" width="62" height="17" rx="7"/><rect data-z="L1" x="42" y="24" width="62" height="12" rx="6"/><rect data-z="R2" x="216" y="4" width="62" height="17" rx="7"/><rect data-z="R1" x="216" y="24" width="62" height="12" rx="6"/></g>
<path class="cp" d="M74 40H246C286 40 300 82 307 132 314 184 300 202 284 202 260 202 246 164 226 154H94C74 164 60 202 36 202 20 202 6 184 13 132 20 82 34 40 74 40Z"/>
<path data-z="croix" class="b" d="M66 62h14v13h13v14H80v13H66V89H53V75h13Z"/>
<circle class="so" cx="117" cy="128" r="25"/><circle data-z="stick" class="b" cx="117" cy="128" r="15"/>${fleche('h', 117, 95)}${fleche('b', 117, 161)}${fleche('g', 84, 128)}${fleche('d', 150, 128)}
<circle class="so" cx="203" cy="128" r="25"/><circle class="b" cx="203" cy="128" r="15"/>
<g class="bt"><circle data-z="Y" cx="247" cy="62" r="12"/><circle data-z="X" cx="225" cy="83" r="12"/><circle data-z="B" cx="269" cy="83" r="12"/><circle data-z="A" cx="247" cy="104" r="12"/><rect data-z="Select" x="131" y="82" width="22" height="11" rx="5"/><rect data-z="Start" x="167" y="82" width="22" height="11" rx="5"/></g>
<g class="tx"><text x="73" y="17">L2</text><text x="73" y="34">L1</text><text x="247" y="17">R2</text><text x="247" y="34">R1</text><text x="247" y="67">Y</text><text x="225" y="88">X</text><text x="269" y="88">B</text><text x="247" y="109">A</text><text class="pt" x="142" y="106">Select</text><text class="pt" x="178" y="106">Start</text></g></svg>`;

const AUTO = 'La moto accélère toute seule : laissez-la prendre de la vitesse.', RAMPE = 'Foncez droit sur le tremplin.';
// z : boutons à allumer ; c : commandes du jeu qui prouvent l'appui ; air : consigne une fois en l'air.
const L = {
  gaz: { t: 'Accélérer', z: ['R2'], c: ['gaz'], manette: `Tenez ${k('R2')} jusqu’à 70 km/h.`, clavier: `Tenez ${k('↑')} jusqu’à 70 km/h.`, tele: AUTO, tactile: AUTO },
  frein: { t: 'Freiner', z: ['L2'], c: ['frein'], manette: `Prenez un peu de vitesse, puis tenez ${k('L2')} jusqu’à l’arrêt.`, clavier: `Prenez un peu de vitesse, puis tenez ${k('↓')} jusqu’à l’arrêt.`, tele: `Tenez ${k('▼')} jusqu’à l’arrêt.`, tactile: 'Tenez ▼ jusqu’à l’arrêt.' },
  gauche: { t: 'Tourner à gauche', z: ['stick', 'sg'], c: ['gauche'], manette: `Tout en roulant, poussez le ${k('stick')} à gauche.`, clavier: `Tout en roulant, tenez ${k('←')}.`, tele: `Tenez ${k('◀')}.`, tactile: 'Tenez ◀.' },
  droite: { t: 'Tourner à droite', z: ['stick', 'sd'], c: ['droite'], manette: `Tout en roulant, poussez le ${k('stick')} à droite.`, clavier: `Tout en roulant, tenez ${k('→')}.`, tele: `Tenez ${k('▶')}.`, tactile: 'Tenez ▶.' },
  nitro: { t: 'Nitro', z: ['X'], c: ['nitro'], manette: `Tenez ${k('X')} : la moto bondit.`, clavier: `Tenez ${k('Maj')} : la moto bondit.`, tele: `Tenez ${k('OK')} : la moto bondit.`, tactile: 'Tenez N₂O : la moto bondit.' },
  derape: { t: 'Dérapage', z: ['B', 'stick', 'sg', 'sd'], c: ['derape'], manette: `En roulant vite, tenez ${k('B')} et tournez le ${k('stick')}. Déraper recharge le nitro.`, clavier: `En roulant vite, tenez ${k('Espace')} et tournez. Déraper recharge le nitro.`, tele: `Appuyez sur ${k('CH')}, puis tenez ${k('◀')} ou ${k('▶')}. Déraper recharge le nitro.`, tactile: 'Tenez DRIFT et tournez. Déraper recharge le nitro.' },
  saut: { t: 'Sauter', z: ['R2'], c: ['gaz'], manette: `Tenez ${k('R2')} et foncez droit sur le tremplin.`, clavier: `Tenez ${k('↑')} et foncez droit sur le tremplin.`, tele: RAMPE, tactile: RAMPE, air: { manette: 'Vous volez ! Laissez la moto se poser.', clavier: 'Vous volez ! Laissez la moto se poser.', tele: 'Vous volez ! Laissez la moto se poser.', tactile: 'Vous volez ! Laissez la moto se poser.' }, za: [] },
  back: { t: 'Backflip', z: ['R2'], c: ['gaz'], manette: `Foncez sur le tremplin. En l’air : ${k('stick')} vers le bas.`, clavier: `Foncez sur le tremplin. En l’air : ${k('↓')}.`, tele: `Foncez sur le tremplin. En l’air : ${k('▼')}.`, tactile: 'Foncez sur le tremplin. En l’air : ▼.', air: { manette: `Maintenant ! ${k('stick')} vers le bas, puis lâchez après un tour.`, clavier: `Maintenant ! Tenez ${k('↓')}, puis lâchez après un tour.`, tele: `Maintenant ! Tenez ${k('▼')}, puis lâchez après un tour.`, tactile: 'Maintenant ! Tenez ▼, puis lâchez après un tour.' }, za: ['stick', 'sb'], ca: ['bas'] },
  front: { t: 'Frontflip', z: ['R2'], c: ['gaz'], manette: `Foncez sur le tremplin. En l’air : ${k('stick')} vers le haut.`, clavier: `Foncez sur le tremplin. En l’air : lâchez puis tenez ${k('↑')}.`, tele: `Foncez sur le tremplin. En l’air : ${k('▲')}.`, tactile: 'Foncez sur le tremplin. En l’air : ▲.', air: { manette: `Maintenant ! ${k('stick')} vers le haut, puis lâchez après un tour.`, clavier: `Maintenant ! Lâchez, puis tenez ${k('↑')} pendant un tour.`, tele: `Maintenant ! Tenez ${k('▲')}, puis lâchez après un tour.`, tactile: 'Maintenant ! Tenez ▲, puis lâchez après un tour.' }, za: ['stick', 'sh'], ca: ['haut'] },
  spin: { t: '360°', z: ['R2'], c: ['gaz'], manette: `Foncez sur le tremplin. En l’air : ${k('B')} et ${k('stick')} sur le côté.`, clavier: `Foncez sur le tremplin. En l’air : ${k('Espace')} et ${k('→')}.`, tele: `Foncez sur le tremplin. En l’air : ${k('CH')} puis ${k('▶')}.`, tactile: 'Foncez sur le tremplin. En l’air : DRIFT et ▶.', air: { manette: `Maintenant ! ${k('B')} et ${k('stick')} sur le côté, puis lâchez après un tour.`, clavier: `Maintenant ! ${k('Espace')} et ${k('→')}, puis lâchez après un tour.`, tele: `Maintenant ! ${k('CH')}, puis tenez ${k('▶')} pendant un tour.`, tactile: 'Maintenant ! DRIFT et ▶, puis lâchez après un tour.' }, za: ['B', 'stick', 'sg', 'sd'], ca: ['derape'] },
  place: { t: 'Se replacer', z: ['Y'], c: ['replace'], manette: `Coincé quelque part ? Appuyez sur ${k('Y')} pour revenir sur la route.`, clavier: `Coincé quelque part ? Appuyez sur ${k('R')} pour revenir sur la route.`, tele: `Coincé quelque part ? ${k('Retour')}, puis « Se replacer sur la route ».`, tactile: '' },
  pause: { t: 'Pause', z: ['Start'], c: ['pause'], manette: `Appuyez sur ${k('Start')} pour la pause, puis encore pour reprendre.`, clavier: `Appuyez sur ${k('P')} pour la pause, puis encore pour reprendre.`, tele: `Appuyez sur ${k('Retour')}, puis choisissez « Reprendre » avec ${k('OK')}.`, tactile: 'Touchez II en haut à droite, puis « Reprendre ».' },
};
const PASSER = { manette: `${k('Select')} Passer cette étape`, clavier: `${k('N')} Passer cette étape`, tele: `${k('Retour')} Pause, puis « Passer cette étape »`, tactile: 'II : pause, puis « Passer cette étape »' };
const ACTION = { gaz: 'accélérer', frein: 'freiner', nitro: 'nitro', derape: 'dérapage', pause: 'pause' };

export class PanneauEcole {
  constructor(parent) {
    const d = (this.el = document.createElement('div')); d.id = 'lecon'; d.innerHTML = `<div class="dessin">${MANETTE_SVG}</div><div class="cs"><div class="lbl"></div><b></b><p></p><i><u></u></i><small></small></div>`; parent.append(d);
    this.n = d.querySelector('.lbl'); this.t = d.querySelector('b'); this.p = d.querySelector('p'); this.b = d.querySelector('u'); this.s = d.querySelector('small'); this.z = [...d.querySelectorAll('[data-z]')]; this.cle = ''; this.appareil = () => 'clavier'; this.manette = null;
  }
  maj(m) {
    const a = this.appareil(), l = L[m.lecon], air = m.vol && l.air, M = this.manette, perso = a === 'manette' && M && M.type === 'réglage perso', etat = m.bravo > 0 ? 'ok' : m.rate > 0 ? 'rate' : air ? 'air' : '', cle = [a, m.k, etat, perso].join('|');
    if (cle !== this.cle) {
      this.cle = cle; this.el.className = `${a} ${etat}`; this.n.textContent = `ÉTAPE ${m.k + 1} SUR ${m.liste.length}`; this.t.textContent = etat === 'ok' ? 'Bravo !' : etat === 'rate' ? 'Presque ! On recommence.' : l.t; this.s.innerHTML = PASSER[a];
      let h = (air || l)[a]; if (perso && !air && ACTION[l.c[0]]) h = h.replace(/<kbd>(R2|L2|X|B|Start)<\/kbd>/, `votre bouton « ${ACTION[l.c[0]]} »`); if (etat !== 'ok' && etat !== 'rate') this.p.innerHTML = h;
      const z = etat === 'ok' || etat === 'rate' ? [] : air ? l.za : l.z; for (const e of this.z) e.classList.toggle('vise', !perso && z.includes(e.dataset.z));
    }
    this.b.style.transform = `scaleX(${m.prog.toFixed(3)})`;
    if (a === 'manette' && M) { const c = air ? l.ca : l.c, on = !!c && c.some((x) => (M.v[x] || 0) > 0.5); if (on !== this.on) { this.on = on; this.el.classList.toggle('tenu', on); } }
  }
}
