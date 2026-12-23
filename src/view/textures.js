// 캔버스로 그리는 텍스처 — 공, 자개 테두리, 천, 표시 고리
import * as THREE from 'three';
import {HANDS} from './hands.js';

export const ATTR_COLOR = ['#e2402c', '#f5b51e', '#2b86ea'];
export const ATTR_DEEP = ['#7d1410', '#96590a', '#0f3f8f'];
const PEARL = ['#c9f2e6', '#f0cfee', '#cfdcff', '#eef6cc', '#ffdcd0', '#bfe6f5', '#f7e3ff'];

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c;
}
function tex(c, {srgb = true, repeat = false} = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; return t;
}
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const handCache = new Map();
/** 손 그림: 윤곽선(line)으로 둘러싸인 안쪽을 fill로 채운 그림판을 만든다 */
export function handCanvas(attr, line, fill) {
  const key = attr + line + fill; if (handCache.has(key)) return handCache.get(key);
  const N = 256, c = canvas(N, N, g => {
    g.translate(8, 8); g.scale((N - 16) / 1000, (N - 16) / 1000); const p = new Path2D(HANDS[attr]); g.fill(p); g.lineWidth = 14; g.stroke(p);
    const im = g.getImageData(0, 0, N, N), d = im.data, out = new Uint8Array(N * N), st = [0];
    while (st.length) { const i = st.pop(); if (out[i] || d[i * 4 + 3] > 110) continue; out[i] = 1; const x = i % N; if (x) st.push(i - 1); if (x < N - 1) st.push(i + 1); if (i >= N) st.push(i - N); if (i < N * N - N) st.push(i + N); }
    const L = rgb(line), F = rgb(fill);
    for (let i = 0; i < N * N; i++) { const k = i * 4; if (out[i]) { d[k] = L[0]; d[k + 1] = L[1]; d[k + 2] = L[2]; } else { const a = d[k + 3] / 255; for (let q = 0; q < 3; q++) d[k + q] = L[q] * a + F[q] * (1 - a); d[k + 3] = 255; } }
    g.putImageData(im, 0, 0);
  });
  handCache.set(key, c); return c;
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function drawHand(g, attr, cx, cy, size, line, fill) { g.drawImage(handCanvas(attr, line, fill), cx - size / 2, cy - size / 2, size, size); }

/** 반구 하나에 입히는 원판 텍스처. kind: attr 번호 | 'bomb' | 'fog' */
export function ballTexture(kind, ench) {
  return tex(canvas(512, 512, (g, w) => {
    const c = w / 2, attr = typeof kind === 'number' ? kind : -1;
    const col = attr >= 0 ? ATTR_COLOR[attr] : kind === 'bomb' ? '#23232b' : '#8794ad', deep = attr >= 0 ? ATTR_DEEP[attr] : kind === 'bomb' ? '#0c0c10' : '#4d5a75';
    const r = g.createRadialGradient(c, c, c * .3, c, c, c); r.addColorStop(0, col); r.addColorStop(.75, col); r.addColorStop(1, deep);
    g.fillStyle = r; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(255,240,205,.6)'; g.lineWidth = 5; g.beginPath(); g.arc(c, c, c * .60, 0, 7); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(c, c, c * .65, 0, 7); g.stroke();
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.beginPath(); g.arc(c + Math.cos(a) * c * .73, c + Math.sin(a) * c * .73, 6, 0, 7); g.fillStyle = 'rgba(255,240,205,.65)'; g.fill(); }
    if (ench === 'geumchil') { g.fillStyle = 'rgba(255,214,90,.85)'; g.beginPath(); g.arc(c, c, c * .82, 0, 7); g.arc(c, c, c * .56, 0, 7, true); g.fill(); }
    if (kind === 'bomb') {
      g.fillStyle = '#ff7a2e'; g.beginPath(); g.arc(c, c, c * .50, 0, 7); g.fill(); g.fillStyle = '#23232b'; g.beginPath(); g.arc(c, c, c * .42, 0, 7); g.fill();
      g.strokeStyle = '#ffd34d'; g.lineWidth = 14; g.lineCap = 'round';
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.beginPath(); g.moveTo(c + Math.cos(a) * 30, c + Math.sin(a) * 30); g.lineTo(c + Math.cos(a) * 80, c + Math.sin(a) * 80); g.stroke(); }
      return;
    }
    g.fillStyle = '#c99a3c'; g.beginPath(); g.arc(c, c, c * .525, 0, 7); g.fill();
    const m = g.createRadialGradient(c, c * .8, 10, c, c, c * .5); m.addColorStop(0, '#efe3c8'); m.addColorStop(1, '#dccba4'); g.fillStyle = m;
    g.beginPath(); g.arc(c, c, c * .495, 0, 7); g.fill();
    if (attr >= 0) drawHand(g, attr, c, c, c * .84, '#1d1016', ['#e8452f', '#f7b415', '#2f8df5'][attr]);
    else { g.fillStyle = '#4d5a75'; g.font = `900 ${c * .8}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', c, c * 1.04); }
  }));
}

/** 자개를 박은 옻칠 테두리 (가로로 반복) */
export function najeonTexture() {
  return tex(canvas(1024, 192, (g, w, h) => {
    g.fillStyle = '#0d0a10'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${120 + rnd() * 80},${60 + rnd() * 60},${70 + rnd() * 60},${rnd() * .07})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    const shell = (path, base) => { g.save(); path(); g.clip(); for (let i = 0; i < 26; i++) { g.fillStyle = PEARL[Math.floor(rnd() * PEARL.length)]; g.globalAlpha = .55 + rnd() * .45; const x = base[0] - 60 + rnd() * 120, y = base[1] - 60 + rnd() * 120; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x + rnd() * 80 - 40, y + rnd() * 80 - 40); g.fill(); } g.restore(); };
    const fill = (path, x, y) => { g.fillStyle = PEARL[Math.floor(rnd() * PEARL.length)]; path(); g.fill(); shell(path, [x, y]); };
    for (const y of [12, h - 12]) for (let x = 0; x < w; x += 16) { const p = () => { g.beginPath(); g.rect(x + 1, y - 3, 13, 6); }; fill(p, x, y); }
    const petal = (cx, cy, r, a, s) => () => { g.beginPath(); g.save(); g.translate(cx, cy); g.rotate(a); g.ellipse(r, 0, s, s * .56, 0, 0, 7); g.restore(); };
    for (let k = 0; k < 2; k++) {
      const cx = 256 + k * 512, cy = h / 2;
      g.lineWidth = 5; g.lineCap = 'round';                                   // 덩굴
      for (const s of [-1, 1]) {
        g.strokeStyle = PEARL[(k + (s + 1)) % 7]; g.beginPath(); g.moveTo(cx + s * 40, cy); g.bezierCurveTo(cx + s * 100, cy - 70, cx + s * 170, cy + 80, cx + s * 256, cy); g.stroke();
        g.lineWidth = 4; g.beginPath(); for (let t = 0; t < 26; t++) { const a = t * .32, r = 28 - t; g[t ? 'lineTo' : 'moveTo'](cx + s * (152 + Math.cos(a) * r), cy - 26 + Math.sin(a) * r); } g.stroke();
        for (const [x, y, a] of [[78, -34, -.8], [112, 8, .7], [150, 40, .9], [196, 44, -.3], [214, -16, -.9], [180, -50, .2]]) fill(petal(cx + s * x, cy + y, 0, a * s, 17), cx + s * x, cy + y);
      }
      for (let i = 0; i < 8; i++) fill(petal(cx, cy, 34, i / 8 * Math.PI * 2, 19), cx, cy);      // 모란
      for (let i = 0; i < 8; i++) fill(petal(cx, cy, 18, (i + .5) / 8 * Math.PI * 2, 11), cx, cy);
      g.fillStyle = '#e8b84a'; g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.fill();
      const dx = cx + 256, d = () => { g.beginPath(); g.moveTo(dx % w, cy - 20); g.lineTo(dx % w + 12, cy); g.lineTo(dx % w, cy + 20); g.lineTo(dx % w - 12, cy); }; fill(d, dx % w, cy);
    }
  }), {repeat: true});
}

/** 당구대 천: 같은 색으로 수놓은 구름무늬 */
export function feltTexture(base, light, dark) {
  return tex(canvas(1024, 1024, (g, w) => {
    g.fillStyle = base; g.fillRect(0, 0, w, w);
    const cloud = (x, y, s, a) => {
      g.save(); g.translate(x, y); g.scale(s, s); g.globalAlpha = a; g.strokeStyle = light; g.lineWidth = 3.2; g.lineCap = 'round';
      const spiral = (cx, cy, d, r) => { g.beginPath(); for (let t = 0; t <= 30; t++) { const an = t * .30 * d + (d > 0 ? Math.PI : 0), q = r * (1 - t / 36); g[t ? 'lineTo' : 'moveTo'](cx + Math.cos(an) * q, cy + Math.sin(an) * q); } g.stroke(); };
      spiral(-26, 0, 1, 20); spiral(26, 0, -1, 20); spiral(0, -18, 1, 17);
      for (const k of [0, 7]) { g.beginPath(); g.moveTo(-46, 16 + k); g.bezierCurveTo(-20, 32 + k, 10, 8 + k, 74, 24 + k); g.stroke(); }
      g.restore();
    };
    for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) cloud(85 + i * 171 + (j % 2) * 85, 64 + j * 128, .62, .17);
    g.globalAlpha = 1;
    const d = g.getImageData(0, 0, w, w), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const n = (rnd() - .5) * 15; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
    g.putImageData(d, 0, 0);
    g.globalAlpha = .05; g.strokeStyle = dark; for (let i = 0; i < 700; i++) { const x = rnd() * w, y = rnd() * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 14 - 7, y + rnd() * 14 - 7); g.stroke(); }
  }), {repeat: true});
}

export function glowTexture(stops = [[0, 1], [.25, .55], [.6, .12], [1, 0]]) {
  return tex(canvas(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [p, a] of stops) r.addColorStop(p, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, w, w); }));
}
/** 내 공을 두르는 고리 */
export function ringTexture(dashes) {
  return tex(canvas(256, 256, (g, w) => {
    const c = w / 2; g.translate(c, c);
    const r = g.createRadialGradient(0, 0, 60, 0, 0, 126); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.35, 'rgba(255,255,255,.55)'); r.addColorStop(.55, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(-c, -c, w, w); g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round';
    for (let i = 0; i < dashes; i++) { const a = i / dashes * Math.PI * 2; g.beginPath(); g.arc(0, 0, 92, a, a + Math.PI * 2 / dashes * (dashes > 1 ? .62 : 1)); g.stroke(); }
  }));
}
export function shockTexture() {
  return tex(canvas(256, 256, (g, w) => { const r = g.createRadialGradient(128, 128, 70, 128, 128, 127); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.72, 'rgba(255,255,255,.35)'); r.addColorStop(.88, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }));
}
/** 도깨비불 */
export function flameTexture() {
  return tex(canvas(128, 128, (g) => {
    for (const [s, a] of [[1, .25], [.8, .4], [.55, .9]]) { g.save(); g.translate(64, 78); g.scale(s, s); g.globalAlpha = a; const r = g.createRadialGradient(0, 6, 0, 0, 0, 52); r.addColorStop(0, '#fff'); r.addColorStop(.6, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, -72); g.bezierCurveTo(10, -36, 40, -22, 38, 10); g.bezierCurveTo(36, 46, -36, 46, -38, 10); g.bezierCurveTo(-38, -14, -8, -26, 0, -72); g.fill(); g.restore(); }
  }));
}
export function zoneTexture(attr) {
  return tex(canvas(256, 256, (g, w) => {
    const c = 128; g.fillStyle = ATTR_COLOR[attr]; g.globalAlpha = .34; g.beginPath(); g.arc(c, c, 122, 0, 7); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = ATTR_COLOR[attr]; g.lineWidth = 9; g.beginPath(); g.arc(c, c, 118, 0, 7); g.stroke();
    g.strokeStyle = '#fff2d0'; g.lineWidth = 3; g.setLineDash([12, 10]); g.beginPath(); g.arc(c, c, 102, 0, 7); g.stroke();
    drawHand(g, attr, c, c, 130, '#2a1a1c', '#fff2d4');
  }));
}
export function taegeukTexture() {
  return tex(canvas(256, 256, (g, w) => {
    const im = g.createImageData(w, w), col = ATTR_COLOR.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const dx = (x - 127.5) / 128, dy = (y - 127.5) / 128, r = Math.hypot(dx, dy), k = (y * w + x) * 4;
      let a = (Math.atan2(dy, dx) - Math.sin(Math.min(1, r / .8) * Math.PI) * .9 + Math.PI * 5) / (Math.PI * 2) * 3, c = col[Math.floor(a) % 3];
      if (r > .80) c = [240, 226, 196]; if (r > .97) c = [180, 130, 50];
      im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }));
}
export function woodTexture() {
  return tex(canvas(256, 256, (g, w) => {
    g.fillStyle = '#7a4a2a'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 90; i++) { const y = rnd() * w; g.strokeStyle = rnd() < .5 ? `rgba(40,20,10,${rnd() * .4})` : `rgba(210,150,90,${rnd() * .3})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + rnd() * 12 - 6, 170, y + rnd() * 12 - 6, 256, y); g.stroke(); }
  }), {repeat: true});
}
