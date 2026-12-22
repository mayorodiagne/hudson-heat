// Textures dessinées au canvas (façades, vitrines, néons, écrans, sols).
import * as THREE from 'three';
import { makeRng } from '../core/util.js';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export let maxAniso = 4;
export const setAniso = (v) => { maxAniso = Math.min(8, v); };
function tex(c, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; return t;
}
const FONT = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';

// 16 x 16 fenêtres par texture : une carte couleur et une carte lumière.
export function facade(style) {
  const N = 16, S = 64, [a, g] = cv(N * S, N * S), [b, e] = cv(N * S, N * S), r = makeRng(77 + style * 13);
  const P = [
    { wall: '#3d5570', frame: '#55708e', win: ['#2a4a6e', '#35608a', '#6f6fa0'], lit: ['#ffe2a8', '#cfe8ff', '#fff4d8'], p: 0.42, x: 3, y: 10, w: 58, h: 48 },
    { wall: '#9a8d92', frame: '#7d7078', win: ['#33405c', '#3c4a6a', '#5a5478'], lit: ['#ffd590', '#ffe9c0', '#ffc070'], p: 0.38, x: 12, y: 12, w: 40, h: 40 },
    { wall: '#a0584a', frame: '#c9a48c', win: ['#2c3450', '#38405e', '#4a4260'], lit: ['#ffcf80', '#ffb860', '#ffe6b0'], p: 0.4, x: 18, y: 12, w: 28, h: 40 },
    { wall: '#b89a7c', frame: '#8e735c', win: ['#30395a', '#3a4468', '#554a68'], lit: ['#ffd488', '#fff0c8', '#ffb868'], p: 0.42, x: 15, y: 8, w: 34, h: 46 },
    { wall: '#2b2a44', frame: '#45426a', win: ['#1f2746', '#2a3560', '#3c3a6c'], lit: ['#ff9ad8', '#8fe4ff', '#ffe49a', '#c8a0ff'], p: 0.55, x: 5, y: 8, w: 54, h: 46 },
  ][style];
  g.fillStyle = P.wall; g.fillRect(0, 0, a.width, a.height); e.fillStyle = '#000'; e.fillRect(0, 0, b.width, b.height);
  if (style === 2) { g.fillStyle = 'rgba(40,10,10,.16)'; for (let y = 0; y < a.height; y += 6) { g.fillRect(0, y, a.width, 1); for (let x = (y / 6) % 2 ? 0 : 7; x < a.width; x += 14) g.fillRect(x, y, 1, 6); } }
  if (style === 3) { g.fillStyle = 'rgba(255,240,220,.22)'; for (let x = 0; x < N; x++) g.fillRect(x * S, 0, 8, a.height); }
  if (style === 1) { g.fillStyle = 'rgba(255,255,255,.1)'; for (let y = 0; y < N; y++) g.fillRect(0, y * S + 2, a.width, 6); }
  for (let j = 0; j < N; j++) { const floorLit = r() < 0.12; for (let i = 0; i < N; i++) {
    const x = i * S + P.x, y = j * S + P.y;
    g.fillStyle = P.frame; g.fillRect(x - 3, y - 3, P.w + 6, P.h + 6);
    const lit = floorLit || r() < P.p;
    g.fillStyle = r.pick(P.win); g.fillRect(x, y, P.w, P.h);
    g.fillStyle = 'rgba(255,170,190,.16)'; g.beginPath(); g.moveTo(x, y + P.h); g.lineTo(x + P.w * 0.6, y); g.lineTo(x + P.w, y); g.lineTo(x + P.w * 0.4, y + P.h); g.fill();
    if (lit) {
      const c = r.pick(P.lit), k = r.range(0.45, 1); e.globalAlpha = k; e.fillStyle = c; e.fillRect(x, y, P.w, P.h);
      e.globalAlpha = 0.55; e.fillStyle = '#000'; if (r() < 0.45) e.fillRect(x, y, P.w, P.h * r.range(0.2, 0.55)); if (r() < 0.25) e.fillRect(x + P.w * r.range(0.1, 0.6), y + P.h * 0.4, P.w * 0.2, P.h * 0.6);
      e.globalAlpha = 1; g.globalAlpha = 0.35; g.fillStyle = c; g.fillRect(x, y, P.w, P.h); g.globalAlpha = 1;
    }
    g.fillStyle = P.frame; e.fillStyle = '#000';
    if (style === 2 || style === 3) { g.fillRect(x, y + P.h / 2 - 1, P.w, 3); e.fillRect(x, y + P.h / 2 - 1, P.w, 3); }
    else { for (let k = 1; k < 3; k++) { g.fillRect(x + (P.w * k) / 3, y, 2, P.h); e.fillRect(x + (P.w * k) / 3, y, 2, P.h); } }
    if (style === 2) { g.fillStyle = '#d8b8a0'; g.fillRect(x - 4, y + P.h + 2, P.w + 8, 4); }
  } }
  return { map: tex(a), glow: tex(b) };
}

// Vitrines du rez-de-chaussée : 8 boutiques.
export function storefront() {
  const W = 2048, H = 256, [a, g] = cv(W, H), [b, e] = cv(W, H), r = makeRng(5);
  g.fillStyle = '#2c2734'; g.fillRect(0, 0, W, H); e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  const aw = ['#c8324a', '#2a7f9e', '#d98a1e', '#3f8f4e', '#8a3fae', '#c94f86', '#2f5fc0', '#b8a030'], li = ['#ffd9a0', '#bfeaff', '#ffc27a', '#fff1cc', '#ffb0e0', '#ffe0a0', '#c8ffe8', '#ffd0a0'];
  for (let i = 0; i < 8; i++) {
    const x = i * 256;
    g.fillStyle = ['#4a3b3a', '#39404e', '#4c3a4a', '#3a4540'][i % 4]; g.fillRect(x, 0, 256, H);
    const win = (wx, wy, ww, wh, k) => {
      for (const q of [g, e]) { const gr = q.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, li[i]); gr.addColorStop(1, '#7a4a3a'); q.globalAlpha = q === e ? k : 1; q.fillStyle = gr; q.fillRect(x + wx, wy, ww, wh); q.globalAlpha = 1; }
      for (let n = 0; n < 7; n++) { const bx = x + wx + r() * (ww - 20), bw = r.range(8, 22), bh = r.range(20, wh * 0.6); for (const q of [g, e]) { q.fillStyle = q === g ? ['#3a2a3a', '#6a3040', '#2a4a5a', '#8a6a30'][n % 4] : 'rgba(0,0,0,.72)'; q.fillRect(bx, wy + wh - bh, bw, bh); } }
    };
    win(14, 92, 150, 118, 0.85); win(182, 92, 58, 164, 0.6);
    g.fillStyle = '#1a161e'; g.fillRect(x + 170, 80, 8, 176); g.fillRect(x + 88, 92, 4, 118); e.fillStyle = '#000'; e.fillRect(x + 88, 92, 4, 118); g.fillRect(x + 208, 92, 3, 164);
    // auvent rayé et bandeau lumineux
    for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? '#efe6dc' : aw[i]; g.fillRect(x + 6 + k * 15.25, 62, 15.5, 32); }
    g.fillStyle = aw[i]; g.fillRect(x + 6, 14, 244, 44); e.globalAlpha = 0.5; e.fillStyle = aw[i]; e.fillRect(x + 6, 14, 244, 44); e.globalAlpha = 1;
    const w = ['ÉPICERIE', 'LAVERIE', 'DINER', 'FLEURS', 'DISQUES', 'BARBIER', 'CAFÉ', 'BAGELS'][i];
    for (const q of [g, e]) { q.fillStyle = '#fff7e0'; q.font = `900 32px ${FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(w, x + 128, 38); }
  }
  return { map: tex(a), glow: tex(b) };
}

// Atlas des néons : à gauche 2x8 enseignes horizontales, à droite 8x2 enseignes verticales.
export function neonAtlas() {
  const [c, g] = cv(2048, 1024);
  g.fillStyle = '#0c0814'; g.fillRect(0, 0, 2048, 1024);
  const col = ['#ff3d9a', '#31e0ff', '#ffb02e', '#8dff5a', '#c07bff', '#ff5a3d', '#ffe14a', '#4d8bff'];
  const neon = (f, color) => { g.lineJoin = 'round'; g.shadowColor = color; for (const [b, w, s, al] of [[34, 9, color, 0.8], [16, 6, color, 1], [4, 2.5, '#fff', 0.95]]) { g.shadowBlur = b; g.lineWidth = w; g.strokeStyle = s; g.globalAlpha = al; f(); } g.globalAlpha = 1; g.shadowBlur = 0; };
  const H = ['PIZZA', 'JAZZ CLUB', 'KARAOKÉ', 'NOUILLES', 'BOWLING', 'TATOUAGE', 'OUVERT 24H', 'CINÉMA', 'ARCADE', 'DISCO', 'GLACES', 'COCKTAILS', 'MOTEL', 'BILLARD', 'CABARET', 'BURGERS'];
  H.forEach((t, i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 128, k = col[(i * 3 + 1) % 8];
    neon(() => { g.beginPath(); g.roundRect(x + 16, y + 14, 480, 100, 22); g.stroke(); }, col[(i * 5 + 2) % 8]);
    g.font = `900 58px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; neon(() => g.strokeText(t, x + 256, y + 67, 430), k); });
  const V = ['HÔTEL', 'BAR', 'THÉÂTRE', 'CAFÉ', 'CLUB', 'SUSHI', 'DINER', 'TACOS', 'BLUES', 'LOTO', 'MOTEL', 'NÉON', 'RADIO', 'GRILL', 'BAINS', 'JEUX'];
  V.forEach((t, i) => { const x = 1024 + (i % 8) * 128, y = Math.floor(i / 8) * 512, k = col[(i * 3) % 8];
    neon(() => { g.beginPath(); g.roundRect(x + 12, y + 12, 104, 488, 20); g.stroke(); }, col[(i * 7 + 3) % 8]);
    const st = 460 / t.length, fs = Math.min(74, st * 0.86); g.font = `900 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...t].forEach((ch, q) => neon(() => g.strokeText(ch, x + 64, y + 28 + st * (q + 0.5)), k)); });
  return tex(c, false);
}
export const neonUV = { h: (i) => { const x = (i % 2) * 0.25, y = 1 - (Math.floor(i / 2) + 1) / 8; return [x + 0.004, y + 0.006, x + 0.246, y + 0.119]; }, v: (i) => { const x = 0.5 + (i % 8) / 16, y = i < 8 ? 0.5 : 0; return [x + 0.003, y + 0.006, x + 0.0595, y + 0.494]; } };

// Atlas 2x4 des écrans géants (publicités fictives).
export function screenAtlas() {
  const [c, g] = cv(1024, 1024), W = 512, H = 256;
  const T = (s, x, y, f, col, a = 'center') => { g.font = `900 ${f}px ${FONT}`; g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, x, y, 480); };
  const cell = (i, f) => { g.save(); g.translate((i % 2) * W, Math.floor(i / 2) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); f(); g.restore(); };
  const grad = (a, b, v = false) => { const q = g.createLinearGradient(0, 0, v ? 0 : W, H); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, W, H); };
  cell(0, () => { grad('#2a0a5a', '#ff2d8a', true); for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,${160 + i * 8},60,.9)`; g.fillRect(156, 60 + i * 15, 200, 11); } T('HUDSON', 256, 92, 84, '#fff'); T('HEAT', 256, 174, 98, '#ffe14a'); });
  cell(1, () => { grad('#ff7a1a', '#ffd21a'); g.fillStyle = '#c21c3a'; g.beginPath(); g.arc(120, 128, 82, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(120, 128, 52, 0, 7); g.fill(); T('KRONK', 345, 100, 72, '#7a1020'); T('le snack qui claque', 345, 165, 27, '#7a1020'); });
  cell(2, () => { grad('#03253a', '#0fb8d8'); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(160,255,255,${0.1 + i * 0.03})`; g.lineWidth = 3; g.beginPath(); g.arc(400, 300, 40 + i * 14, 0, 7); g.stroke(); } T('VAGUE FM', 220, 100, 70, '#fff'); T('98.8  tout en synthé', 220, 166, 32, '#bff'); });
  cell(3, () => { grad('#1a1a1a', '#5a0a2a'); g.fillStyle = '#ff2040'; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(40 + i * 70, 256); g.lineTo(76 + i * 70, 40 + (i % 3) * 34); g.lineTo(112 + i * 70, 256); g.fill(); } T('MINUIT 13', 256, 110, 76, '#fff'); T('LE FILM · CE SOIR', 256, 176, 34, '#ffd0d8'); });
  cell(4, () => { grad('#b8ffe0', '#29c98a'); g.fillStyle = '#ff6fae'; for (const [x, y] of [[90, 100], [140, 100], [115, 60]]) { g.beginPath(); g.arc(x, y, 38, 0, 7); g.fill(); } g.fillStyle = '#c98a4a'; g.beginPath(); g.moveTo(66, 118); g.lineTo(164, 118); g.lineTo(115, 236); g.fill(); T('GLAGLA', 335, 104, 74, '#0b5a3c'); T('glaces givrées', 335, 168, 36, '#0b5a3c'); });
  cell(5, () => { grad('#3a1a8a', '#8a3aff'); g.fillStyle = 'rgba(255,255,255,.15)'; for (let i = 0; i < 12; i++) g.fillRect(i * 46, 0, 20, 256); T('BONDIS', 256, 82, 76, '#ffe14a'); T('PLUS HAUT', 256, 164, 76, '#fff'); });
  cell(6, () => { grad('#ff2d6f', '#7a0a4a'); g.strokeStyle = '#fff'; g.lineWidth = 12; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(20 + i * 34, 40); g.lineTo(80 + i * 34, 128); g.lineTo(20 + i * 34, 216); g.stroke(); } T('TURBO', 375, 96, 62, '#fff'); T('GOMINA', 375, 160, 58, '#ffd21a'); });
  cell(7, () => { grad('#0a0a18', '#1a2a6a', true); const r = makeRng(9); for (let i = 0; i < 22; i++) { const h = r.range(30, 190); g.fillStyle = `hsl(${190 + i * 7},90%,${45 + (i % 3) * 10}%)`; g.fillRect(i * 24, 256 - h, 18, h); } T('VILLE EN FÊTE', 256, 62, 54, '#fff'); });
  return tex(c, false);
}

const noise = (g, w, h, n, r, cols, s0, s1, al) => { for (let i = 0; i < n; i++) { g.globalAlpha = al * r(); g.fillStyle = r.pick(cols); const s = r.range(s0, s1); g.fillRect(r() * w, r() * h, s, s); } g.globalAlpha = 1; };
export function asphalt() {
  const [c, g] = cv(512, 512), r = makeRng(3); g.fillStyle = '#6f7080'; g.fillRect(0, 0, 512, 512);
  noise(g, 512, 512, 9000, r, ['#4e4c5c', '#878494', '#5a5868'], 1, 3, 0.5);
  g.strokeStyle = 'rgba(48,46,60,.28)'; g.lineWidth = 1.3; for (let k = 0; k < 4; k++) { g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y); for (let i = 0; i < 9; i++) { x += r.range(-34, 34); y += r.range(-34, 34); g.lineTo(x, y); } g.stroke(); }
  for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(70,68,82,.3)'; g.fillRect(r() * 400, r() * 400, r.range(40, 110), r.range(40, 110)); }
  return tex(c);
}
export function pavement(kind) {
  const [c, g] = cv(256, 256), r = makeRng(8);
  const K = { trottoir: ['#a39aa6', '#8b8290', 4], bois: ['#9a7458', '#6e4f3c', 8], place: ['#b3a3b0', '#8e7e92', 4], terre: ['#8c7360', '#7a624f', 0], herbe: ['#4f8a52', '#3f7646', 0], terrain: ['#3f7a86', '#3a6f7a', 0] }[kind];
  g.fillStyle = K[0]; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 2200, r, [K[1], '#ffffff', '#000000'], 1, 3, 0.16);
  if (kind === 'herbe') { for (let i = 0; i < 1500; i++) { g.strokeStyle = r.pick(['#5f9a58', '#3c6e42', '#6fa860']); g.globalAlpha = 0.4; const x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-2, 2), y - r.range(3, 8)); g.stroke(); } g.globalAlpha = 1; }
  if (K[2]) { const n = K[2], s = 256 / n; g.strokeStyle = K[1]; g.lineWidth = 2; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(0, i * s + 1); g.lineTo(256, i * s + 1); g.stroke(); if (kind !== 'bois') { g.beginPath(); g.moveTo(i * s + 1, 0); g.lineTo(i * s + 1, 256); g.stroke(); } } }
  if (kind === 'place') { g.fillStyle = 'rgba(255,120,190,.18)'; g.fillRect(0, 0, 64, 64); g.fillRect(128, 128, 64, 64); g.fillStyle = 'rgba(90,200,255,.16)'; g.fillRect(64, 192, 64, 64); g.fillRect(192, 64, 64, 64); }
  return tex(c);
}
// Silhouette lointaine de l'autre rive.
export function skyline() {
  const [c, g] = cv(4096, 256), r = makeRng(41);
  for (let layer = 0; layer < 2; layer++) {
    let x = 0; while (x < 4096) { const w = r.range(18, 60), k = 0.5 + 0.5 * Math.sin(x * 0.006 + layer * 2) * Math.sin(x * 0.0021 + 1), h = r.range(24, 70) + k * r.range(20, 110) * (layer ? 0.75 : 1);
      g.fillStyle = layer ? '#5c3a6e' : '#8a5688'; g.fillRect(x, 256 - h, w, h); if (r() < 0.2) g.fillRect(x + w / 2 - 1, 256 - h - 22, 3, 22);
      if (layer) for (let yy = 256 - h + 6; yy < 250; yy += 8) for (let xx = x + 4; xx < x + w - 5; xx += 7) if (r() < 0.32) { g.fillStyle = r() < 0.7 ? '#ffd08a' : '#ffa0c8'; g.fillRect(xx, yy, 3, 4); }
      x += w; } }
  const t = tex(c); t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export function textSign(lines, w, h, bg, fg, size) {
  const [c, g] = cv(w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, w / 2, (h * (i + 0.5)) / lines.length, w - 16)); return tex(c, false);
}
