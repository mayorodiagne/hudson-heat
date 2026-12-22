// Interface de test : window.__game (état, pas de simulation, téléportation, touches, modes).
import { stockage } from './core/stockage.js';
export function installDebug(app) {
  const { game, input, stage, hud } = app; const KEYS = { gauche: 'left', droite: 'right', haut: 'up', bas: 'down', gaz: 'up', frein: 'down', espace: 'hand', maj: 'nitro' };
  const r2 = (v) => Math.round(v * 100) / 100;
  window.__game = {
    app, game,
    state() {
      const p = game.player, m = game.mode;
      return { screen: app.screen, paused: app.paused, mode: m.id, niveau: game.niveau, playing: game.state === 'play', time: r2(game.time), x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), slip: r2(p.slip), speed: r2(p.speed), kmh: Math.round(p.speed * 3.6), pitch: r2(p.pitch), grounded: p.grounded, crashed: p.crashed, nitro: Math.round(p.nitro), score: Math.round(game.score.total), combo: game.score.combo, stats: { ...game.score.stats },
        timeLeft: r2(m.timeLeft ?? 0), stars: m.stars, bust: r2(game.bust), cops: game.police.cops.filter((c) => c.on).map((c) => ({ x: r2(c.v.x), z: r2(c.v.z), d: Math.round(c.dist) })), hp: m.hp, arrests: m.arrests, level: m.level, pos: m.id === 'duel' ? m.pos : undefined, lap: m.id === 'duel' ? m.racers[0].lap : undefined, cp: m.id === 'duel' ? m.racers[0].cp : m.n, beacon: game.beacons[0].on ? { x: game.beacons[0].x, z: game.beacons[0].z } : null, result: game.result, quality: stage.level, eco: stage.eco, tv: input.tv, frameMs: stage.avg ? r2(stage.avg * 1000) : null };
    },
    // Passe en pas manuel : la boucle d'animation s'arrête, step(n) avance la simulation de n pas.
    manual(on = true) { app.manual = on; }, step(n = 1) { for (let i = 0; i < n && game.state === 'play'; i++) game.step(); return this.state(); },
    // Avance n pas avec rendu à chaque image (caméra, effets, interface).
    frames(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { app.simulate(dt); app.renderFrame(dt, 1); } return this.state(); }, render() { app.renderFrame(1 / 60, 1); },
    teleport(x, z, yaw = game.player.yaw, speed = 0, y = null) { game.player.reset(x, z, yaw, speed, y); game._lx = x; game._lz = z; game.camYaw = yaw; game.camX = x; game.camZ = z; app.dyn.sync(1, app.time, 0, game.demo); app.cam.reset(app.dyn.playerModel); },
    keys(o) { for (const k in input.sim) input.sim[k] = 0; for (const k in o) input.sim[KEYS[k] || k] = o[k] ? 1 : 0; }, start(mode, opt) { app.start(mode, opt); }, menu() { app.menu(); }, restart() { app.restart(); }, pause(on = true) { app.pause(on); }, finish() { if (game.mode.timeLeft !== undefined) game.mode.timeLeft = 0; },
    autopilot(on = true) { app.forceAuto = on; game.autopilot = on; }, seed(s) { game.seed = s; }, quality(n) { stage.auto = false; stage.setLevel(n); }, clearRecords() { for (const m of ['cavale', 'traque', 'duel']) for (const n of ['', '.n1', '.n2', '.n4', '.n5']) stockage.suppr('record.' + m + n); hud.refreshRecords(); },
    jumps: app.city.jumps.map((j) => ({ id: j.id, name: j.name, kind: j.kind, run: j.run, land: j.land })),
    info() { const i = stage.r.info; return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length }; },
  };
}
