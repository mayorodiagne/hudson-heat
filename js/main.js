// Point d'entrée : assemble simulation, rendu, son et interface.
import { buildCity } from './world/city.js';
import { Game } from './game/game.js';
import { Input } from './core/input.js';
import { DT } from './core/config.js';
import { Stage } from './view/stage.js';
import { buildCityMesh } from './view/citymesh.js';
import { Dynamic } from './view/dynamic.js';
import { Effects } from './view/effects.js';
import { ChaseCam } from './view/camera.js';
import { flameTime } from './view/models.js';
import { Hud } from './ui/hud.js';
import { Audio } from './ui/audio.js';
import { Attract } from './ui/attract.js';
import { lightPhase } from './game/lights.js';
import { clamp } from './core/util.js';
import { installDebug } from './debug.js';
import { TV, FPS, TOUCHES } from './core/plateforme.js';
import { Manette } from './core/manette.js';
import { stockage } from './core/stockage.js';
import { VERSION } from './core/version.js';
import { NavTV } from './ui/navtv.js';
import { afficheFps, pageTouches } from './ui/diagnostic.js';

const isTouch = !TV && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
const fail = (e) => { console.error(e); const l = document.getElementById('loading'); l.classList.remove('out'); document.getElementById('load-t').textContent = webgl2() ? 'Le jeu n’a pas pu démarrer : ' + (e && e.message ? e.message : 'erreur inconnue') : 'Impossible de démarrer : cet appareil ne fournit pas WebGL 2, indispensable au jeu.'; };
const webgl2 = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
// TV, après le niveau de qualité 3 : distance d'affichage, trafic et particules réduits par paliers.
const ECO = [{ loin: 560, portee: 1, trafic: 72, part: 1 }, { loin: 380, portee: 0.62, trafic: 42, part: 0.5 }, { loin: 270, portee: 0.42, trafic: 26, part: 0.3 }];

function boot() {
  const stage = new Stage(document.getElementById('c'), isTouch || TV ? 2 : 0, TV), city = buildCity(), game = new Game(city), view = buildCityMesh(stage.scene, city), dyn = new Dynamic(stage.scene, game, stage.cam), fx = new Effects(stage.scene, stage.cam);
  const cam = new ChaseCam(stage.cam, city.w), attract = new Attract(stage.cam, city.w), hud = new Hud(game), audio = new Audio(TV), input = new Input(), manette = (input.manette = new Manette());
  const app = { stage, city, game, view, dyn, fx, cam, attract, hud, audio, input, manette, screen: 'title', paused: false, manual: false, time: 0, acc: 0, lastMode: 'cavale', lastOpt: {} };
  stage.onSize = (h, a) => fx.setSize(h, a, view.uH); dyn.preload(); stage.resize(); addEventListener('resize', () => stage.resize()); game.input = input; input.attach();

  stage.onEco = (n) => { const E = ECO[n]; stage.scene.fog.near = E.loin / 8; stage.scene.fog.far = E.loin; view.portee = dyn.portee = E.portee; game.traffic.limite = E.trafic; fx.setPart(E.part); hud.cadence = 3 + n; };
  document.getElementById('version').textContent = 'v' + VERSION;
  if (TV) { document.body.classList.add('tv'); input.tv = input.autoGas = true; hud.setKeys('tv'); hud.cadence = 3; app.nav = new NavTV(app); const k = () => document.documentElement.style.setProperty('--k', Math.min(innerHeight / 745, innerWidth / 1324).toFixed(4)); k(); addEventListener('resize', k); window.focus(); }

  // Message court en bas de l'écran (TV et ordinateur).
  const bulle = document.getElementById('tv-info'); let bulleT = 0; const annonce = (app.annonce = (x, ms = 5000) => { bulle.textContent = x; bulle.classList.remove('hidden'); clearTimeout(bulleT); bulleT = setTimeout(() => bulle.classList.add('hidden'), ms); });

  // ---------- événements de la simulation ----------
  game.listener = (type, x, y, z, p, o) => {
    if (game.demo && type !== 'fin' && type !== 'objet' && type !== 'geyser' && type !== 'mur' && type !== 'choc') return;
    const near = clamp(1 - Math.hypot(x - game.player.x, z - game.player.z) / 90, 0, 1), snd = !game.demo, me = o === game.player;
    switch (type) {
      case 'figure': hud.pop(o, p); if (o === 'NEAR MISS!') audio.near(); else audio.trick(p > 900 ? 2 : 1); break;
      case 'combo': hud.bigText('COMBO x' + p); audio.combo(p); break;
      case 'rotation': hud.pop(o === 'back' ? 'BACKFLIP!' : o === 'front' ? 'FRONTFLIP!' : '360 !', 0); audio.whoosh(); break;
      case 'envol': audio.whoosh(); break;
      case 'atterri': if (near > 0) { fx.dust(x, y, z, me ? 7 : 3, 4); if (p > 9) fx.sparks(x, y + 0.1, z, me ? 14 : 4, 5); if (snd && me) { audio.land(p); cam.shake(clamp(p / 34, 0.05, 0.5)); } } break;
      case 'choc': if (near > 0) { fx.sparks(x, y, z, Math.min(26, 5 + p * 0.7), 4 + p * 0.16); if (snd) { audio.hit(p * near); if (me) cam.shake(clamp(p / 36, 0.12, 0.8)); } } break;
      case 'mur': if (near > 0) { fx.sparks(x, y, z, Math.min(24, 5 + p * 0.6), 4 + p * 0.12, game.player.vx * 0.2, game.player.vz * 0.2); if (snd) { audio.hit(p * near * 0.8); if (me) cam.shake(clamp(p / 40, 0.05, 0.7)); } } break;
      case 'frotte': if (near > 0.3) { fx.sparks(x, y, z, 2, 4, game.player.vx * 0.35, game.player.vz * 0.35); if (snd) audio.scrape(); } break;
      case 'chute': if (near > 0) { fx.sparks(x, y, z, 34, 9); fx.dust(x, y, z, 12, 6); if (snd) { audio.crash(); if (me) cam.shake(1); } } break;
      case 'plouf': if (near > 0) { fx.splash(x, z, city.w.base(x, z) < 0 && Math.hypot(x - 120, z - 250) < 60 ? 0.1 : -2.8); if (snd) audio.splash(); } break;
      case 'objet': fx.dust(x, y, z, 2, 2); if (snd) audio.prop(); break;
      case 'geyser': fx.geyser(o.hx, o.hz); if (snd) { audio.prop(); audio.splash(); } break;
      case 'derape': { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); if (p > 0.1 && game.tick % 2 === 0) fx.puff(x - s * 0.8, y + 0.15, z - c * 0.8, o.vx * 0.15, 0.6, o.vz * 0.15, 0.55, 0.7, 0.34 * p); break; }
      case 'pad': if (me) { audio.pad(); hud.pop('TURBO !', 0); } break;
      case 'lecon': audio.checkpoint(); break;
      case 'checkpoint': audio.checkpoint(); if (p) hud.bigText(`+${p} s`); hud.pop('CHECKPOINT', o); for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28; fx.fire.add(x + Math.cos(a) * 11, 0.5, z + Math.sin(a) * 11, Math.cos(a) * 3, 8 + Math.random() * 14, Math.sin(a) * 3, 0.9, 0.7, -0.3, 0.2, 1.8, 2.4, 0.9, 9, 0.5); } break;
      case 'tour': audio.checkpoint(); hud.bigText(p >= game.mode.C.laps ? 'DERNIER TOUR' : `TOUR ${p}`); break;
      case 'etoile': audio.star(true); hud.bigText(TV ? `RECHERCHÉ ${p} / 5` : '★'.repeat(p)); break;
      case 'etoileMoins': audio.star(false); break;
      case 'semes': audio.trick(2); hud.pop('POLICE SEMÉE !', p); break;
      case 'barrage': audio.star(true); hud.pop('BARRAGE DEVANT !', 0); break;
      case 'arrestation': audio.arrest(); hud.bigText('ARRÊTÉ !'); hud.pop(`+${p} s`, o); cam.shake(0.5); break;
      case 'fugitif': if (p > 1) hud.pop(`Fugitif nº ${p} repéré`, 0); break;
      case 'compte': hud.bigText('PRÊT ?'); audio.beep(false); break;
      case 'partez': hud.bigText('PARTEZ !'); audio.beep(true); break;
      case 'gagne': if (game.time - (app.posT || 0) < 3 && game.time > (app.posT || 0)) break; app.posT = game.time; hud.pop(`${p}${p === 1 ? 'er' : 'e'} !`, 0); audio.combo(7 - p); break;
      case 'rivalArrive': hud.pop(`${o} est arrivé (${p}${p === 1 ? 'er' : 'e'})`, 0); break;
      case 'retour': if (!game.demo) cam.reset({ yaw: game.player.yaw, y: game.player.y }); break;
      case 'fin': if (game.demo) { app.wantDemo = true; break; } app.endT = o.reason === 'arrivee' ? 0.6 : 0.9; app.endR = o; audio.end(o.win); audio.duck(true); hud.bigText(o.title); if (o.reason === 'busted') cam.shake(0.4); break;
    }
  };
  game.traffic.onHonk = () => { if (!game.demo) audio.horn(); };

  // ---------- changements d'écran ----------
  const resetView = () => { fx.clear(); app.acc = 0; dyn.sync(1, app.time, 0, game.demo); cam.reset(dyn.playerModel); };
  app.start = (mode, opt = {}) => {
    bulle.classList.add('hidden'); if (mode === 'ecole') { opt = { ...opt, sans: isTouch ? ['place'] : [] }; if (manette.idx >= 0) manette.prend(); }
    app.lastMode = mode; app.lastOpt = opt; app.endR = null; app.endT = 0; app.wantDemo = false; app.paused = false; app.screen = 'play'; game.demo = false; game.autopilot = !!app.forceAuto; input.clear(); dyn.setPlayerSkin(mode === 'traque' ? 'police' : 'joueur');
    hud.show('play'); hud.begin(mode); game.start(mode, opt); hud.cls(hud.el.touch, 'hidden', !isTouch); resetView(); audio.duck(false); audio.level(1); document.activeElement && document.activeElement.blur && document.activeElement.blur();
    if (mode === 'cavale') hud.bigText('FUYEZ !'); else if (mode === 'traque') hud.bigText('ATTRAPEZ-LE !'); else if (mode === 'ecole') hud.bigText('C’EST PARTI !');
  };
  app.restart = () => app.start(app.lastMode, { ...app.lastOpt, niveau: hud.niveau });
  const demo = () => { app.wantDemo = false; game.demo = true; game.autopilot = true; dyn.setPlayerSkin('joueur'); game.start('duel', { course: 0 }); game.lock = 0.05; attract.reset(); resetView(); };
  app.menu = () => { app.screen = 'title'; app.paused = false; app.endR = null; input.clear(); hud.show('title'); hud.cls(hud.el.touch, 'hidden', true); demo(); audio.level(0); audio.duck(false); };
  app.pause = (on) => { if (app.screen !== 'play' || app.endR || app.paused === on) return; app.paused = on; hud.show(on ? 'pause' : 'play'); input.clear(); audio.duck(on); if (game.mode.onPause) game.mode.onPause(on); };
  app.passer = () => { app.pause(false); if (game.mode.passer && game.state === 'play') game.mode.passer(); };
  const lblAide = () => { document.getElementById('b-aide').textContent = `Aide à la conduite : ${game.aide ? 'oui' : 'non'}`; };
  app.setAide = (on) => { game.aide = on; stockage.set('aide', on ? 1 : 0); lblAide(); }; const ad = stockage.get('aide'); game.aide = ad === null ? TV : ad === '1'; lblAide(); // sur TV : active au départ
  app.mute = () => { audio.setMuted(!audio.muted); lblMute(); };
  const lblMute = () => { document.getElementById('b-mute').firstChild.textContent = audio.muted ? 'Activer le son ' : 'Couper le son '; }; lblMute();
  app.son = () => { hud.show('son'); }; app.reglageManette = () => { hud.show('manette'); };
  hud.ecole.manette = manette; hud.ecole.appareil = () => (manette.actif ? 'manette' : TV ? 'tele' : isTouch ? 'tactile' : 'clavier');
  app.launch = (mode) => app.start(mode, { niveau: hud.niveau, ...(mode === 'duel' ? { course: hud.course } : {}) });

  // ---------- manette ----------
  manette.onAppui = (k, repete) => {
    audio.unlock(); const d = input.dernier; if (!repete && d && !d.copie && (d.nom === k || (k === 'pause' && (d.nom === 'lecture' || d.nom === 'menu'))) && input.now() - d.t < 150) return; // la TV a déjà transmis ce bouton comme une touche
    if (app.screen === 'play' && !app.paused) { if (k === 'pause') app.pause(true); else if (k === 'replace') game.manualRespawn(); else if (k === 'select' && game.mode.id === 'ecole') app.passer(); return; }
    if (k === 'select') { if (app.screen === 'title') app.launch('ecole'); return; }
    if (TV) { if (app.nav.ecranNom === 'manette' || (k === 'retour' && app.screen === 'title')) return; const n = k === 'pause' ? (app.paused ? 'lecture' : 'ok') : k; if (['gauche', 'droite', 'haut', 'bas', 'ok', 'retour', 'lecture'].includes(n)) app.nav.touche(n); return; }
    const a = { gauche: 'nav:left', droite: 'nav:right', haut: 'nav:up', bas: 'nav:down' }[k]; if (app.paused) { if (k === 'ok' || k === 'pause') app.pause(false); else if (k === 'retour') app.menu(); return; }
    if (k === 'ok' || k === 'pause') input.onAction('enter'); else if (k === 'replace') input.onAction('key:KeyN'); else if (k === 'retour' && app.screen === 'end') app.menu(); else if (a && !repete) input.onAction(a);
  };
  manette.onActif = (on) => { hud.setKeys(on ? 'manette' : TV ? 'tv' : isTouch); document.body.classList.toggle('manette', on); };
  manette.onBranche = () => { if (!TV || app.nav.ecranNom !== 'manette') annonce(app.screen === 'title' && !stockage.get('ecole') ? 'Manette détectée. Select : entraînement, pour apprendre les boutons.' : 'Manette détectée.', app.screen === 'title' && !stockage.get('ecole') ? 6000 : 2500); };
  manette.onPerdue = (servait) => { if (servait) { manette.onActif(false); app.pause(true); } annonce('Manette déconnectée.', 4000); };

  input.onAny = () => audio.unlock();
  input.onAction = (a) => {
    if (a === 'mute') { app.mute(); return true; }
    if (a === 'hidden') { app.pause(true); if (TV) audio.suspend(true); return false; } if (a === 'visible') { if (TV) audio.suspend(false); return false; }
    if (a.startsWith('tele:')) return app.nav.touche(a.slice(5));
    if (a === 'key:KeyN' && (app.screen === 'title' || app.screen === 'end')) { hud.setNiveau(hud.niveau + 1); audio.ui(); return true; }
    if (app.screen === 'title') {
      if (a === 'key:KeyE') { app.launch('ecole'); return true; }
      if (a === 'enter') { app.launch(hud.mode); return true; } if (a === 'nav:left') { hud.select(hud.sel - 1); audio.ui(); } if (a === 'nav:right') { hud.select(hud.sel + 1); audio.ui(); } if (hud.sel === 2 && (a === 'nav:up' || a === 'nav:down')) { hud.setCourse(hud.course + (a === 'nav:up' ? -1 : 1)); audio.ui(); }
      const n = { 'key:Digit1': 0, 'key:Digit2': 1, 'key:Digit3': 2, 'key:Numpad1': 0, 'key:Numpad2': 1, 'key:Numpad3': 2 }[a]; if (n !== undefined) { hud.select(n); app.launch(hud.mode); } return false;
    }
    if (app.screen === 'end') { if (a === 'enter' || a === 'respawn') { app.restart(); return true; } if (a === 'pause') { app.menu(); return true; } return false; }
    if (a === 'pause') { app.pause(!app.paused); return true; }
    if (app.paused) { if (a === 'enter') { app.restart(); return true; } if (a === 'key:Backspace') { app.menu(); return true; } return false; }
    if (a === 'key:KeyN' && game.mode.id === 'ecole') { app.passer(); return true; }
    if (a === 'respawn') { game.manualRespawn(); return true; } return false;
  };
  document.addEventListener('pointerdown', () => audio.unlock());
  document.addEventListener('click', (e) => {
    const nv = e.target.closest('[data-niveau]'); if (nv) { hud.setNiveau(Number(nv.dataset.niveau)); audio.ui(); nv.blur(); return; }
    const co = e.target.closest('#courses span'); if (co) { hud.select(2); hud.setCourse(Number(co.dataset.course)); audio.ui(); return; }
    const c = e.target.closest('.card'); if (c) { hud.select([...hud.el.cards.children].indexOf(c)); app.launch(c.dataset.mode); return; }
    const b = e.target.closest('[data-act]'); if (!b) return; audio.ui(); ({ pause: () => app.pause(true), resume: () => app.pause(false), restart: app.restart, menu: app.menu, mute: app.mute, son: app.son, manette: app.reglageManette, ecole: () => app.launch('ecole'), passer: app.passer, aide: () => app.setAide(!game.aide), replace: () => { app.pause(false); game.manualRespawn(); } })[b.dataset.act]();
  });
  for (const c of hud.el.cards.children) c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hud.select([...hud.el.cards.children].indexOf(c)); });
  if (isTouch) {
    document.body.classList.add('touch'); hud.setKeys(true); input.autoGas = true;
    // Un doigt peut glisser d'un bouton à l'autre : l'état est recalculé à chaque mouvement.
    const upd = (e) => { if (app.screen !== 'play') return; for (const k in input.touch) input.touch[k] = 0; for (const t of e.touches) { const b = document.elementFromPoint(t.clientX, t.clientY)?.closest?.('#touch [data-k]'); if (b) input.touch[b.dataset.k] = 1; } for (const b of hud.el.touch.querySelectorAll('[data-k]')) b.classList.toggle('on', !!input.touch[b.dataset.k]); };
    for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) document.addEventListener(ev, (e) => { upd(e); if (e.target.closest && e.target.closest('#touch .pad')) e.preventDefault(); }, { passive: false });
  }
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- boucle ----------
  let last = performance.now();
  app.renderFrame = (real, alpha) => {
    const p = game.player, dt = app.paused ? 0 : real * game.timeScale; app.time += dt; flameTime.value = app.time;
    dyn.sync(alpha, app.time, dt, game.demo); const m = dyn.playerModel;
    if (dt > 0) { if (game.demo) attract.update(real, m, p, app.time); else cam.update(dt, m, p); }
    if (!app.paused) {
      if ((p.boosting || p.driftBoost > 0 || p.padT > 0) && !p.crashed) fx.flame(p, m, dt);
      const sk = p.grounded && !p.crashed && (p.drifting || (p.in.brake && p.speed > 14)); fx.skidMark(m.x - Math.sin(m.yaw) * 0.7, m.y, m.z - Math.cos(m.yaw) * 0.7, m.yaw, sk, p.drifting ? 0.55 : 0.32);
      const k = clamp((Math.abs(p.speed) - 42) / 28, 0, 1); fx.update(dt, app.time, game.demo || p.crashed ? 0 : k * 0.34 + (p.boosting ? 0.3 : 0));
      const cop = game.mode.id === 'traque' ? p : dyn.nearDist < 80 ? dyn.nearCop : null; fx.police(cop ? cop.x : 0, cop ? cop.y : 0, cop ? cop.z : 0, !!cop && !game.demo, app.time, cop ? cop.yaw : 0, cop === p ? 0.17 : 1);
    }
    view.update(app.time, stage.cam.position, lightPhase(game.traffic.time, true), lightPhase(game.traffic.time, false));
    if (app.screen !== 'title') hud.update(cam.yaw); audio.update(game, app.screen === 'play' && !app.paused && !app.endR, real); if (TV) app.nav.veille(); stage.render();
  };
  app.simulate = (real) => {
    if (app.paused) return; game.updateSlow(real);
    if (app.endR) { app.endT -= real; if (app.endT <= 0 && app.screen === 'play') { app.screen = 'end'; hud.cls(hud.el.touch, 'hidden', true); hud.end(app.endR); } return; }
    app.acc += real * game.timeScale; let n = 0; while (app.acc >= DT && n < 6) { game.step(); app.acc -= DT; n++; } if (n >= 6) app.acc = 0; if (app.wantDemo) demo();
  };
  const loop = () => {
    requestAnimationFrame(loop); if (!app.manual) manette.update(input.now()); const now = performance.now(), raw = (now - last) / 1000; last = now; if (app.manual) return; const real = Math.min(raw, 0.1);
    app.simulate(real); app.renderFrame(real, clamp(app.acc / DT, 0, 1)); if (!app.paused) stage.monitor(raw);
    if (app.screen === 'play' && !app.paused && ++app.mt % 60 === 0) { const M = game.mode; audio.level(M.id === 'cavale' ? (M.stars >= 4 ? 3 : M.stars >= 2 ? 2 : 1) : M.id === 'traque' ? (M.level > 2 ? 3 : 2) : M.id === 'ecole' ? 1 : M.racers[0].lap >= M.C.laps - 1 ? 3 : 2); }
  }; app.mt = 0;

  installDebug(app); app.menu(); stage.warmup(); app.renderFrame(0.016, 1);
  document.getElementById('loading').classList.add('out'); requestAnimationFrame(loop); if (FPS) afficheFps(app);
}
// Laisse l'écran de chargement s'afficher avant la construction de la ville.
if (TOUCHES) pageTouches();
else requestAnimationFrame(() => setTimeout(() => { try { if (!webgl2()) throw new Error('WebGL 2 absent'); boot(); } catch (e) { fail(e); } }, 30));
