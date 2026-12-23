// 당구대 모양과 장치. 좌표는 모두 테이블 중심 기준(px), y는 화면 아래쪽이 +.
export const BALL_R = 20, KING_R = 27, BUMPER_R = 30, WALL_T = 7, ZONE_R = 38, PORTAL_R = 27;

function poly(n, R) {
  const v = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; v.push({x: Math.cos(a) * R, y: Math.sin(a) * R}); }
  return v;
}
function roundRect(hw, hh, cr, seg) {
  const v = [], cs = [[hw - cr, hh - cr, 0], [-hw + cr, hh - cr, 90], [-hw + cr, -hh + cr, 180], [hw - cr, -hh + cr, 270]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= seg; i++) {
    const a = (a0 + 90 * i / seg) * Math.PI / 180;
    v.push({x: cx + Math.cos(a) * cr, y: cy + Math.sin(a) * cr});
  }
  return v;
}
const RECT = () => roundRect(440, 220, 56, 7), HEX = () => poly(6, 370), CIRC = () => poly(64, 320);

export const MAPS = {
  rect:   {name: '당구대', verts: RECT, spawnX: 300},
  hex:    {name: '육각', verts: HEX, bumpers: [[0, 0]], spawnX: 250},
  circle: {name: '원형', verts: CIRC, round: 320, bumpers: [[0, 0]], spawnX: 205},
  lab:    {name: '변신 연구소', verts: HEX, bumpers: [[0, 0]], spawnX: 270, zones: [[0, -190, 0], [165, 95, 1], [-165, 95, 2]]},
  gate:   {name: '두억시니 문', verts: RECT, spawnX: 300, walls: [[0, -220, 0, -75], [0, 75, 0, 220]], portals: [[-375, -155, 375, 155], [-375, 155, 375, -155]]},
  fort:   {name: '요새', verts: CIRC, round: 320, spawnX: 235, walls: [[-150, -70, -70, -150], [70, -150, 150, -70], [150, 70, 70, 150], [-70, 150, -150, 70]], zones: [[0, -55, 0], [48, 28, 1], [-48, 28, 2]]},
};

/** 모양 + 장치를 물리 계산용 자료로 만든다. extra의 항목은 맵 기본값을 대신한다. */
export function makeTable(mapKey, extra = {}) {
  const m = MAPS[mapKey], pick = k => extra[k] || m[k] || [];
  const verts = m.verts(), round = m.round || 0, edges = [];
  if (!round) for (let i = 0; i < verts.length; i++) {
    const a = verts[i], c = verts[(i + 1) % verts.length], dx = c.x - a.x, dy = c.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    let nx = -dy / len, ny = dx / len;
    if (-a.x * nx - a.y * ny < 0) { nx = -nx; ny = -ny; }
    edges.push({ax: a.x, ay: a.y, nx, ny});
  }
  const portals = [];
  pick('portals').forEach(([a, b, c, d], i) => {
    const k = portals.length;
    portals.push({x: a, y: b, r: PORTAL_R, other: k + 1, pair: i}, {x: c, y: d, r: PORTAL_R, other: k, pair: i});
  });
  let inX = Math.max(...verts.map(v => v.x)), inY = Math.max(...verts.map(v => v.y)) - 32;   // 이 안쪽에서는 쿠션 검사가 필요 없다
  if (round) inX = inY = 0;
  else while (inX > 0 && edges.some(e => [[inX, inY], [inX, -inY]].some(([x, y]) => (x - e.ax) * e.nx + (y - e.ay) * e.ny < 32))) { inX -= 4; if (mapKey === 'hex' || mapKey === 'lab') inY = Math.max(120, inY - 1); }
  return {
    mapKey, verts, round, edges, portals, inX, inY, spawnX: m.spawnX,
    walls: pick('walls').map(([ax, ay, bx, by]) => ({ax, ay, bx, by})),
    zones: pick('zones').map(([x, y, attr, r]) => ({x, y, attr, r: r || ZONE_R})),
    bumpers: pick('bumpers').map(([x, y, r]) => ({x, y, r: r || BUMPER_R})),
  };
}

export function segDist(px, py, w) {
  const dx = w.bx - w.ax, dy = w.by - w.ay;
  let t = ((px - w.ax) * dx + (py - w.ay) * dy) / (dx * dx + dy * dy);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - w.ax - dx * t, py - w.ay - dy * t);
}
/** 쿠션까지 남은 거리 (음수면 바깥) */
export function edgeRoom(t, x, y) {
  if (t.round) return t.round - Math.hypot(x, y);
  let m = Infinity;
  for (const e of t.edges) m = Math.min(m, (x - e.ax) * e.nx + (y - e.ay) * e.ny);
  return m;
}
/** 공을 놓아도 되는 자리인가 */
export function isFree(t, x, y, balls, gap = 12, r = BALL_R) {
  if (edgeRoom(t, x, y) < r + 12) return false;
  for (const w of t.walls) if (segDist(x, y, w) < r + WALL_T + 8) return false;
  for (const z of t.zones) if (Math.hypot(x - z.x, y - z.y) < z.r + r * .4) return false;
  for (const p of t.portals) if (Math.hypot(x - p.x, y - p.y) < p.r + r + 8) return false;
  for (const u of t.bumpers) if (Math.hypot(x - u.x, y - u.y) < u.r + r + 8) return false;
  for (const b of balls) if (!b.dead && Math.hypot(x - b.x, y - b.y) < (b.r || BALL_R) + r + gap) return false;
  return true;
}
