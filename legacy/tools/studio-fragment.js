// Embedded into each game's existing closure by tools/build-studio.py.
// 세 HTML이 공유하는 코드: 보드 장치 · 연쇄 보너스 · 수읽기 AI · 새 맵 · 묘수 문제집.

/* ============================================================
   1. 보드 장치 — 내부 벽 · 변신 장판 · 포탈
   좌표는 모두 테이블 중심 기준. 맵(MAPS)과 문제(MISSIONS) 양쪽에서 쓴다.
     walls:   [[x1,y1,x2,y2], ...]      공이 튕기는 나무 벽
     zones:   [[x,y,attr,반지름?], ...]  지나가는 공의 속성을 attr로 바꾸는 장판
     portals: [[ax,ay,bx,by], ...]      한쪽으로 들어가면 다른 쪽으로 나오는 문
============================================================ */
const WALL_T = 7, ZONE_R = 38, PORTAL_R = 27;
const ZONE_COLOR = ['#ff7a59', '#ffd84d', '#c79bff'];
const PORTAL_COLOR = ['#5ee6ff', '#ff7ad9', '#9dff8a'];
let walls = [], zones = [], portalEnds = [];
let quiet = false;                 // true면 효과음·파티클·HUD 없이 물리만 계산 (AI 수읽기·검증용)
let floaters = [];                 // 떠오르는 글자 연출
let shotCaps = [0, 0];             // 이번 샷에서 각 플레이어가 차지한 공 수
let bonusShot = false;             // 지금 쏘는 샷이 연쇄 보너스 샷인가

const baseSetupTable = setupTable;
setupTable = function(){
  baseSetupTable();
  const src = (solo && MISSIONS[currentMission]) || MAPS[mapKey] || {};
  if (solo) bumpers = (src.bumpers || []).map(([x, y]) => ({x: CX + x, y: CY + y, r: BUMPER_R}));
  walls = (src.walls || []).map(([a, b, c, d]) => ({ax: CX + a, ay: CY + b, bx: CX + c, by: CY + d}));
  zones = (src.zones || []).map(([x, y, attr, r]) => ({x: CX + x, y: CY + y, r: r || ZONE_R, attr}));
  portalEnds = [];
  (src.portals || []).forEach(([a, b, c, d], i) => {
    const k = portalEnds.length;
    portalEnds.push({x: CX + a, y: CY + b, r: PORTAL_R, other: k + 1, color: PORTAL_COLOR[i % 3]},
                    {x: CX + c, y: CY + d, r: PORTAL_R, other: k, color: PORTAL_COLOR[i % 3]});
  });
};

// 효과 함수는 quiet 동안 아무것도 하지 않는다
const fxBlip = blip, fxClack = clack, fxParticles = spawnParticles, fxShake = addShake, fxMsg = setMsg;
blip = function(){ if (!quiet) fxBlip.apply(null, arguments); };
clack = function(){ if (!quiet) fxClack.apply(null, arguments); };
spawnParticles = function(){ if (!quiet) fxParticles.apply(null, arguments); };
addShake = function(){ if (!quiet) fxShake.apply(null, arguments); };
setMsg = function(text){
  if (quiet) return;
  // 문제집에서는 문제 설명을 아래 상태 줄(#study-status)이 맡으므로 기본 안내는 비워 둔다
  if (solo && text === undefined){ document.getElementById('turn-msg').textContent = ''; return; }
  fxMsg.apply(null, arguments);
};

function addFloater(x, y, text, color){
  if (!quiet) floaters.push({x, y, text, color, life: 70});
}

// 테이블 변마다 안쪽 법선을 미리 구해 둔다 (모든 맵이 볼록 다각형 → 반평면 검사로 충분)
// 원형 맵(round)은 다각형 대신 진짜 원으로 계산해 쿠션 반사가 매끄럽다.
let edgeCache = [], edgeVerts = null, tableRound = 0;
function tableEdges(){
  if (edgeVerts === verts) return edgeCache;
  edgeVerts = verts; edgeCache = [];
  tableRound = (MAPS[mapKey] && MAPS[mapKey].round) || 0;
  if (tableRound) return edgeCache;
  for (let i = 0; i < verts.length; i++){
    const a = verts[i], c = verts[(i + 1) % verts.length];
    const dx = c.x - a.x, dy = c.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    let nx = -dy / len, ny = dx / len;
    if ((CX - a.x) * nx + (CY - a.y) * ny < 0){ nx = -nx; ny = -ny; }
    edgeCache.push({ax: a.x, ay: a.y, nx, ny});
  }
  return edgeCache;
}
// 물리 한 스텝 — 본문 physicsStep과 같은 규칙에 장치를 더하고, 수읽기에 쓸 수 있게 가볍게 다시 쓴 것.
// 실제 게임·AI 수읽기·문제 검증이 모두 이 함수 하나를 쓴다.
physicsStep = function(){
  const STOP2 = STOP_V * STOP_V, edges = tableEdges();
  for (const b of balls){
    if (b.vx === 0 && b.vy === 0) continue;
    b.x += b.vx; b.y += b.vy;
    b.vx *= FRICTION; b.vy *= FRICTION;
    if (b.vx * b.vx + b.vy * b.vy < STOP2){ b.vx = 0; b.vy = 0; }
  }
  for (const b of balls){
    const br = ballR(b);
    if (tableRound){                          // 원형 쿠션
      const dx = CX - b.x, dy = CY - b.y, d = Math.sqrt(dx * dx + dy * dy), lim = tableRound - br;
      if (d > lim){
        const nx = dx / d, ny = dy / d;
        b.x = CX - nx * lim; b.y = CY - ny * lim;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0){
          b.vx = (b.vx - 2 * vn * nx) * 0.94; b.vy = (b.vy - 2 * vn * ny) * 0.94;
          if (vn < -1) clack(-vn, true);
        }
      }
    }
    for (const e of edges){                  // 바깥 쿠션
      const s = (b.x - e.ax) * e.nx + (b.y - e.ay) * e.ny;
      if (s >= br) continue;
      b.x += (br - s) * e.nx; b.y += (br - s) * e.ny;
      const vn = b.vx * e.nx + b.vy * e.ny;
      if (vn < 0){
        b.vx = (b.vx - 2 * vn * e.nx) * 0.94; b.vy = (b.vy - 2 * vn * e.ny) * 0.94;
        if (vn < -1) clack(-vn, true);
      }
    }
    for (const w of walls){                  // 내부 벽 (두께가 있는 선분)
      const wx = w.bx - w.ax, wy = w.by - w.ay;
      let t = ((b.x - w.ax) * wx + (b.y - w.ay) * wy) / (wx * wx + wy * wy);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = b.x - (w.ax + wx * t), dy = b.y - (w.ay + wy * t), d2 = dx * dx + dy * dy, min = br + WALL_T;
      if (d2 >= min * min || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x += (min - d) * nx; b.y += (min - d) * ny;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0){
        b.vx = (b.vx - 2 * vn * nx) * 0.94; b.vy = (b.vy - 2 * vn * ny) * 0.94;
        if (vn < -1) clack(-vn, true);
      }
    }
    for (const u of bumpers){                // 범퍼 — 살짝 더 튕겨 준다
      const dx = b.x - u.x, dy = b.y - u.y, d2 = dx * dx + dy * dy, min = br + u.r;
      if (d2 >= min * min || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x = u.x + nx * min; b.y = u.y + ny * min;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0){
        b.vx -= 2.3 * vn * nx; b.vy -= 2.3 * vn * ny;
        blip(520, .07, .1);
        spawnParticles(b.x - nx * BALL_R, b.y - ny * BALL_R, '#ffd166', 6);
      }
    }
  }
  let exploding = null;
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++){
    const a = balls[i], b = balls[j];
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, min = ballR(a) + ballR(b);
    if (d2 >= min * min || d2 < 1e-8) continue;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (min - d) / 2;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
    const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rvn >= 0) continue;
    a.vx += rvn * nx; a.vy += rvn * ny;
    b.vx -= rvn * nx; b.vy -= rvn * ny;
    const key = i * 256 + j;
    if (pairCool.has(key)) continue;
    pairCool.set(key, 30);                   // 같은 쌍의 연타 방지
    if (a.bomb || b.bomb){
      exploding = exploding || new Set();
      if (a.bomb) exploding.add(a);
      if (b.bomb) exploding.add(b);
    } else {
      clack(-rvn);
      resolveBattle(a, b, -rvn);
    }
  }
  if (exploding){
    for (const bomb of exploding) explode(bomb);
    balls = balls.filter(b => !exploding.has(b));
    pairCool.clear();                        // 번호 기반 키라 폭탄 제거 후 초기화
  }
  for (const b of balls){
    if (b.bomb) continue;
    for (const z of zones){                  // 변신 장판
      if (b.attr === z.attr || b.attr < 0) continue;
      const dx = b.x - z.x, dy = b.y - z.y;
      if (dx * dx + dy * dy >= z.r * z.r) continue;
      b.attr = z.attr;
      if (b.isKing) b.revealed = true;
      spawnParticles(b.x, b.y, ZONE_COLOR[z.attr], 12);
      blip(520 + z.attr * 110, .07, .16);
    }
    if (b.tp != null){                       // 방금 나온 포탈을 벗어날 때까지는 다시 들어가지 않는다
      const e = portalEnds[b.tp];
      if (!e || Math.hypot(b.x - e.x, b.y - e.y) > e.r + 6) b.tp = null;
      continue;
    }
    if (b.vx === 0 && b.vy === 0) continue;
    for (const e of portalEnds){             // 포탈
      const dx = b.x - e.x, dy = b.y - e.y, lim = e.r * 0.7;
      if (dx * dx + dy * dy >= lim * lim) continue;
      const o = portalEnds[e.other];
      spawnParticles(b.x, b.y, e.color, 10);
      b.x += o.x - e.x; b.y += o.y - e.y; b.tp = e.other;
      spawnParticles(b.x, b.y, o.color, 10);
      blip(880, .06, .14);
      break;
    }
  }
  if (pairCool.size) for (const [k, v] of pairCool) v <= 1 ? pairCool.delete(k) : pairCool.set(k, v - 1);
  if (particles.length){
    for (const p of particles){ p.x += p.vx; p.y += p.vy; p.vx *= .94; p.vy *= .94; p.life--; }
    particles = particles.filter(p => p.life > 0);
  }
};

// 자유 대전: 무작위 배치된 중립 공이 장치와 겹치지 않게 밀어낸다 (플레이어 공은 그대로)
function settleNeutrals(){
  if (!walls.length && !zones.length && !portalEnds.length) return;
  const pushFrom = (b, x, y, min) => {
    let dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy);
    if (d >= min) return false;
    if (d < 0.01){ dx = 1; dy = 0; d = 1; }
    b.x = x + dx / d * min; b.y = y + dy / d * min;
    return true;
  };
  for (let k = 0; k < 80; k++){
    let moved = false;
    for (const b of balls){
      if (b.owner !== NEUTRAL) continue;
      for (const w of walls){
        const q = closestOnSeg(b.x, b.y, w.ax, w.ay, w.bx, w.by);
        if (pushFrom(b, q.x, q.y, BALL_R + WALL_T + 8)) moved = true;
      }
      for (const c of zones) if (pushFrom(b, c.x, c.y, c.r + BALL_R + 6)) moved = true;
      for (const c of portalEnds) if (pushFrom(b, c.x, c.y, c.r + BALL_R + 10)) moved = true;
      for (const u of bumpers) if (pushFrom(b, u.x, u.y, u.r + BALL_R + 6)) moved = true;
      for (const o of balls) if (o !== b && pushFrom(b, o.x, o.y, BALL_R * 2 + 6)) moved = true;
      const p = ensureInside(b.x, b.y, verts, BALL_R + 8);
      if (p.x !== b.x || p.y !== b.y){ b.x = p.x; b.y = p.y; moved = true; }
    }
    if (!moved) break;
  }
}
const baseNewGame = newGame;
newGame = function(){
  floaters = []; shotCaps = [0, 0]; bonusShot = false;
  baseNewGame();
  if (!solo) settleNeutrals();
};

/* ---------- 장치 그리기 (draw()가 공보다 먼저 / 나중에 호출) ---------- */
function drawFeatures(){
  const t = performance.now();
  for (const z of zones){
    const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
    g.addColorStop(0, ZONE_COLOR[z.attr] + '99'); g.addColorStop(1, ZONE_COLOR[z.attr] + '40');
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.fillStyle = g; ctx.fill();
    ctx.save();
    ctx.setLineDash([7, 6]); ctx.lineDashOffset = -t / 55;
    ctx.lineWidth = 2.5; ctx.strokeStyle = ZONE_COLOR[z.attr]; ctx.stroke();
    ctx.globalAlpha = .8;
    drawIcon(ATTR_ICON[z.attr], z.x, z.y + 1, Math.round(z.r * 0.7), '#15110b');
    ctx.restore();
  }
  for (const e of portalEnds){
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 7);
    const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, e.r);
    g.addColorStop(0, '#05080c'); g.addColorStop(.7, '#0b1620'); g.addColorStop(1, e.color + '66');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = e.color;
    for (let k = 0; k < 3; k++){
      const a = t / 420 + k * Math.PI * 2 / 3;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r - 3 - k * 6, a, a + 1.9); ctx.stroke();
    }
  }
  ctx.save();
  ctx.lineCap = 'round';
  for (const w of walls){
    ctx.beginPath(); ctx.moveTo(w.ax + 2, w.ay + 4); ctx.lineTo(w.bx + 2, w.by + 4);
    ctx.lineWidth = WALL_T * 2; ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w.ax, w.ay); ctx.lineTo(w.bx, w.by);
    ctx.lineWidth = WALL_T * 2; ctx.strokeStyle = '#5a3a22'; ctx.stroke();
    ctx.lineWidth = WALL_T * 2 - 6; ctx.strokeStyle = '#9a6a3c'; ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,225,180,.35)'; ctx.stroke();
  }
  ctx.restore();
}
function drawOverlayFx(){
  ctx.save();
  ctx.font = '900 19px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of floaters){
    f.y -= 0.55; f.life--;
    ctx.globalAlpha = Math.min(1, f.life / 25);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
  floaters = floaters.filter(f => f.life > 0);
}

/* ============================================================
   2. 조준 안내선 — 벽·포탈·힘(정지 거리)을 반영
============================================================ */
const STUDY_GUIDES = [   // 단원이 올라갈수록 안내가 줄지만, 수읽기에 필요한 경로는 끝까지 보여 준다
  {maxLen: 1300, maxBounces: 2, showGuide: true, directLen: 200, showArrows: true,  outcome: true},
  {maxLen: 1100, maxBounces: 2, showGuide: true, directLen: 200, showArrows: true,  outcome: true},
  {maxLen: 900,  maxBounces: 2, showGuide: true, directLen: 180, showArrows: true,  outcome: false},
  {maxLen: 800,  maxBounces: 1, showGuide: true, directLen: 160, showArrows: false, outcome: false},
  {maxLen: 700,  maxBounces: 1, showGuide: true, directLen: 140, showArrows: false, outcome: false},
];
const FREE_GUIDE = {maxLen: 1800, maxBounces: 4, showGuide: true, directLen: 220, showArrows: true, outcome: false};
getSoloAimConfig = function(i){
  return solo && MISSIONS[i] ? STUDY_GUIDES[MISSIONS[i].tier] || STUDY_GUIDES[0] : FREE_GUIDE;
};
computeAimGuide = function(ball, ux, uy, powerRatio){
  const cfg = getSoloAimConfig(currentMission);
  if (!cfg.showGuide) return null;
  const r = ballR(ball), STEP = 3;
  let px = ball.x, py = ball.y;
  const pts = [{x: px, y: py}];
  const reach = (powerRatio || 1) * MAX_POW / (1 - FRICTION);   // 마찰만으로 멈출 때까지의 거리
  let maxLen = Math.min(cfg.maxLen, reach);
  let traveled = 0, bounces = 0, tp = -1;
  const reflect = (nx, ny) => {
    const vn = ux * nx + uy * ny;
    if (vn < 0){ ux -= 2 * vn * nx; uy -= 2 * vn * ny; maxLen = traveled + (maxLen - traveled) * 0.94; }
    pts.push({x: px, y: py});
  };
  while (traveled < maxLen){
    px += ux * STEP; py += uy * STEP; traveled += STEP;
    for (const o of balls){
      if (o === ball || Math.hypot(o.x - px, o.y - py) >= r + ballR(o)) continue;
      const nx0 = o.x - px, ny0 = o.y - py, nd = Math.hypot(nx0, ny0) || 1;
      const nx = nx0 / nd, ny = ny0 / nd, un = ux * nx + uy * ny;
      let cx = ux - un * nx, cy = uy - un * ny;
      const cl = Math.hypot(cx, cy);
      if (cl > 0.001){ cx /= cl; cy /= cl; } else { cx = 0; cy = 0; }
      pts.push({x: px, y: py});
      return {pts, hit: {x: px, y: py, target: o, tx: nx, ty: ny, cx, cy, weak: Math.abs(un) < 0.35, full: Math.abs(un) > 0.94}};
    }
    let bounced = false;
    const edges = tableEdges();
    if (tableRound){
      const dx = CX - px, dy = CY - py, d = Math.hypot(dx, dy), lim = tableRound - r;
      if (d > lim){ px = CX - dx / d * lim; py = CY - dy / d * lim; reflect(dx / d, dy / d); bounced = true; }
    }
    for (const e of edges){
      const sd = (px - e.ax) * e.nx + (py - e.ay) * e.ny;
      if (sd >= r) continue;
      px += (r - sd) * e.nx; py += (r - sd) * e.ny;
      reflect(e.nx, e.ny); bounced = true;
      break;
    }
    for (let i = 0; i < walls.length && !bounced; i++){
      const w = walls[i], q = closestOnSeg(px, py, w.ax, w.ay, w.bx, w.by);
      const wx = px - q.x, wy = py - q.y, wd = Math.hypot(wx, wy), min = r + WALL_T;
      if (wd >= min || wd < 0.0001) continue;
      px = q.x + wx / wd * min; py = q.y + wy / wd * min;
      reflect(wx / wd, wy / wd); bounced = true;
    }
    for (let i = 0; i < bumpers.length && !bounced; i++){
      const u = bumpers[i], bx = px - u.x, by = py - u.y, bd = Math.hypot(bx, by), mn = r + u.r;
      if (bd >= mn || bd < 0.0001) continue;
      px = u.x + bx / bd * mn; py = u.y + by / bd * mn;
      reflect(bx / bd, by / bd); bounced = true;
    }
    if (bounced && ++bounces > cfg.maxBounces) return {pts, hit: null, stop: null};
    if (tp >= 0){
      const e = portalEnds[tp];
      if (Math.hypot(px - e.x, py - e.y) > e.r + 6) tp = -1;
    } else for (const e of portalEnds){
      if (Math.hypot(px - e.x, py - e.y) >= e.r * 0.7) continue;
      const o = portalEnds[e.other];
      pts.push({x: px, y: py});
      px += o.x - e.x; py += o.y - e.y; tp = e.other;
      pts.push({x: px, y: py, jump: true});
      break;
    }
  }
  pts.push({x: px, y: py});
  return {pts, hit: null, stop: reach <= cfg.maxLen ? {x: px, y: py} : null};
};
drawAimGuide = function(ball, powerRatio){
  const cfg = getSoloAimConfig(currentMission);
  const dx = ball.x - dragX, dy = ball.y - dragY, d = Math.hypot(dx, dy);
  if (d < 1) return;
  const g = computeAimGuide(ball, dx / d, dy / d, powerRatio);
  if (!g) return;
  ctx.save();
  ctx.setLineDash([4, 5]); ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.strokeStyle = solo ? 'rgba(255,235,120,.85)' : 'rgba(255,255,255,.65)';
  ctx.beginPath();
  ctx.moveTo(g.pts[0].x, g.pts[0].y);
  for (let i = 1; i < g.pts.length; i++){
    if (g.pts[i].jump) ctx.moveTo(g.pts[i].x, g.pts[i].y); else ctx.lineTo(g.pts[i].x, g.pts[i].y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  if (g.stop){                               // 이 힘으로는 여기서 멈춘다
    ctx.beginPath(); ctx.arc(g.stop.x, g.stop.y, ballR(ball), 0, 7);
    ctx.setLineDash([3, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
    ctx.setLineDash([]);
  }
  if (g.hit){
    const h = g.hit, t = h.target;
    let col = solo ? 'rgba(255,235,120,.95)' : 'rgba(255,255,255,.7)';
    if (cfg.outcome && !t.bomb && t.owner !== ball.owner && t.attr !== ball.attr){
      col = beats(ball.attr, t.attr) ? '#7dffa8' : '#ff6b6b';   // 초반 단원: 이기면 초록, 지면 빨강
    }
    ctx.beginPath(); ctx.arc(h.x, h.y, ballR(ball), 0, 7);
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    if (cfg.showArrows){
      const tlen = 95;
      ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + h.tx * tlen, t.y + h.ty * tlen);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.stroke();
      drawArrow(t.x + h.tx * tlen, t.y + h.ty * tlen, h.tx, h.ty, '#ffd166');
      if (!h.full){
        ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x + h.cx * 70, h.y + h.cy * 70);
        ctx.strokeStyle = OWNER_COLOR[cur()]; ctx.lineWidth = 3; ctx.stroke();
        drawArrow(h.x + h.cx * 70, h.y + h.cy * 70, h.cx, h.cy, OWNER_COLOR[cur()]);
      }
    }
  }
  ctx.restore();
};

/* ============================================================
   3. 조용한 시뮬레이션 — 실제 물리 엔진을 그대로 돌려 결과만 얻는다
============================================================ */
let simKingHits = [0, 0];
function simBattle(a, b){
  if (a.owner === b.owner || a.attr < 0 || b.attr < 0) return;
  // 컴퓨터는 가려진 상대 킹볼의 속성을 모른다 → 수읽기에서도 결과를 알 수 없는 충돌로 취급
  if ((a.isKing && !a.revealed && a.owner === 0) || (b.isKing && !b.revealed && b.owner === 0)) return;
  if (a.attr === b.attr) return;
  const [win, lose] = beats(a.attr, b.attr) ? [a, b] : [b, a];
  if (isProtected(lose)) return;
  if (lose.isKing){
    if (lose.hitThisTurn) return;
    lose.hitThisTurn = true; simKingHits[lose.owner]++; lose.vx = 0; lose.vy = 0;
    return;
  }
  lose.owner = win.owner;
  if (lose.obstacle && win.owner === 0) lose.obstacle = false;
}
function simShot(src, idx, vx, vy, maxSteps){
  const keep = [balls, pairCool, particles];
  quiet = true; simKingHits = [0, 0];
  balls = src.map(b => ({...b})); pairCool = new Map(); particles = [];
  balls[idx].vx = vx; balls[idx].vy = vy;
  for (let n = 0; n < (maxSteps || 2200); n++){ physicsStep(); if (allStopped()) break; }
  const out = balls;
  [balls, pairCool, particles] = keep;
  quiet = false;
  return out;
}

/* ============================================================
   4. 연쇄 — 한 샷에 여러 공을 차지하면 연출 + (대전) 보너스 샷
============================================================ */
const baseResolveBattle = resolveBattle;
resolveBattle = function(a, b, impact){
  if (quiet){ simBattle(a, b); return; }
  const oa = a.owner, ob = b.owner;
  baseResolveBattle(a, b, impact);
  const ch = a.owner !== oa ? a : (b.owner !== ob ? b : null);
  if (!ch) return;
  if (ch.owner === NEUTRAL){ addFloater(ch.x, ch.y - 30, '빼앗김!', '#ff8a8a'); return; }
  if (solo) ch.obstacle = false;             // 함정을 이기면 평범한 내 공이 된다
  const n = ++shotCaps[ch.owner];
  addFloater(ch.x, ch.y - 30, n >= 2 ? n + '연쇄!' : '+1', OWNER_COLOR[ch.owner]);
  if (n >= 2) blip(Math.min(1900, 620 * Math.pow(1.2, n - 1)), .11, .24);
};
const baseBeginTurn = beginTurn;
beginTurn = function(){ shotCaps = [0, 0]; baseBeginTurn(); };
const baseEndShot = endShot;
endShot = function(){
  const shooter = cur(), caps = shotCaps[shooter] || 0;
  // 대전: 한 샷에 2개 이상 차지 → 보너스 샷 (보너스 샷에서는 다시 얻지 못함)
  const bonus = !solo && caps >= 2 && !bonusShot && !doubleArmed && !suddenDeath && !deathMatch;
  if (bonus) doubleArmed = true;
  bonusShot = bonus;
  shotCaps = [0, 0];
  baseEndShot();
  if (bonus && phase === 'aim'){
    const msg = `🔥 ${caps}연쇄! ${OWNER_NAME[shooter]} 보너스 샷 — 한 번 더 쏘세요`;
    setMsg(msg);
    if (net) sendSync(msg);
    if (vsAI && cur() === aiIdx) setMsg('🔥 컴퓨터 ' + caps + '연쇄! 보너스 샷');
  }
  if (solo) studyAfterShot();
};

/* ============================================================
   5. 컴퓨터 AI — 보통·어려움은 후보 샷을 실제로 굴려 보고 고른다
============================================================ */
const AI_PLAN = {
  normal: {budget: 160, maxSims: 70,  noise: 0.05,  powJitter: 0.10},
  hard:   {budget: 450, maxSims: 400, noise: 0.008, powJitter: 0.02},
};
const baseAiShoot = aiShoot;
let aiJob = 0;
function aiCandidates(mine){
  const first = [], rest = [];
  for (const a of mine.slice(0, 6)){
    const idx = balls.indexOf(a);
    for (const t of balls){
      if (t === a || t.owner === aiIdx) continue;
      const d = Math.hypot(t.x - a.x, t.y - a.y), base = Math.atan2(t.y - a.y, t.x - a.x);
      const known = !t.bomb && t.attr >= 0 && !(t.isKing && !t.revealed);
      for (const k of [0, 0.55, -0.55]){
        const ang = base + Math.asin(Math.max(-1, Math.min(1, k * (ballR(a) + ballR(t)) / d)));
        for (const pow of [Math.max(1.6, Math.min(MAX_POW, d / 100 + 1.6)), MAX_POW * 0.93]){
          (k === 0 && known && beats(a.attr, t.attr) ? first : rest).push({idx, ang, pow});
        }
      }
    }
  }
  for (let i = rest.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return first.concat(rest);
}
function aiScore(c){
  const out = simShot(balls, c.idx, Math.cos(c.ang) * c.pow, Math.sin(c.ang) * c.pow, 1700);
  const me = [], op = [];
  for (const b of out){ if (b.bomb) continue; if (b.owner === aiIdx) me.push(b); else if (b.owner === 0) op.push(b); }
  let s = (me.length - op.length) * 10 + simKingHits[0] * 30 - simKingHits[aiIdx] * 30;
  if (gameMode !== 'king'){ if (!op.length) s += 500; if (!me.length) s -= 500; }
  for (const m of me) for (const o of op){          // 다음 턴에 주고받을 위협
    const d = Math.hypot(m.x - o.x, m.y - o.y);
    if (d > 300 || (o.isKing && !o.revealed)) continue;
    if (beats(o.attr, m.attr)) s -= (m.isKing ? 8 : 3) * (1 - d / 300);
    else if (beats(m.attr, o.attr)) s += 1.2 * (1 - d / 300);
  }
  return s + Math.random() * 0.4;
}
aiShoot = function(){
  const plan = AI_PLAN[aiLevel];
  const mine = balls.filter(b => b.owner === aiIdx && !b.bomb && b.attr >= 0);
  if (!plan || !mine.length || !vsAI || phase !== 'aim' || cur() !== aiIdx) return baseAiShoot();
  aiTimer = null;
  const cands = aiCandidates(mine), job = ++aiJob, t0 = performance.now(), board = balls;
  if (!cands.length) return baseAiShoot();
  let best = null, i = 0;
  (function work(){
    if (job !== aiJob || !vsAI || phase !== 'aim' || cur() !== aiIdx || balls !== board) return;
    const sliceEnd = performance.now() + 10;
    while (i < cands.length && i < plan.maxSims && performance.now() < sliceEnd){
      const c = cands[i++];
      c.score = aiScore(c);
      if (!best || c.score > best.score) best = c;
    }
    if (i < cands.length && i < plan.maxSims && performance.now() - t0 < plan.budget){ setTimeout(work, 0); return; }
    const a = balls[best.idx];
    const ang = best.ang + (Math.random() - 0.5) * plan.noise;
    const pow = Math.max(1.4, Math.min(MAX_POW, best.pow * (1 + (Math.random() - 0.5) * plan.powJitter)));
    selected = a;
    a.vx = Math.cos(ang) * pow; a.vy = Math.sin(ang) * pow;
    blip(90, .1, .15);
    phase = 'moving';
    setMsg('🤖 컴퓨터 샷!');
  })();
};

/* ============================================================
   6. 새 맵 (자유 대전 · 멀티)
============================================================ */
MAPS.circle.round = 320;
MAPS.lab = {     // 변신 연구소 — 세 장판이 공의 속성을 바꾼다
  verts: () => poly(6, 370, 0), bumpers: [{x: 0, y: 0}], spawns: [{x: -270, y: 0}, {x: 270, y: 0}],
  zones: [[0, -190, 0], [165, 95, 1], [-165, 95, 2]],
};
MAPS.gate = {    // 포탈 당구대 — 가운데 관문과 대각선 포탈
  verts: () => roundRectPoly(440, 220, 56, 7), bumpers: [], spawns: [{x: -300, y: 0}, {x: 300, y: 0}],
  walls: [[0, -220, 0, -75], [0, 75, 0, 220]],
  portals: [[-375, -155, 375, 155], [-375, 155, 375, -155]],
};
MAPS.fort = {    // 요새 — 비스듬한 성벽과 한가운데 변신 장판
  verts: () => poly(64, 320, 0), round: 320, bumpers: [], spawns: [{x: -235, y: 0}, {x: 235, y: 0}],
  walls: [[-150, -70, -70, -150], [70, -150, 150, -70], [150, 70, 70, 150], [-70, 150, -150, 70]],
  zones: [[0, -55, 0], [48, 28, 1], [-48, 28, 2]],
};
document.querySelector('.maps').insertAdjacentHTML('beforeend',
  `<div class="map-btn" data-map="lab"><svg width="54" height="54" viewBox="0 0 54 54"><polygon points="52,27 39.5,48.6 14.5,48.6 2,27 14.5,5.4 39.5,5.4" fill="none" stroke="#ffd166" stroke-width="3"/><circle cx="27" cy="15" r="5" fill="#ff8f70"/><circle cx="38" cy="33" r="5" fill="#ffd166"/><circle cx="16" cy="33" r="5" fill="#b79bff"/></svg><span>변신 연구소</span></div>
   <div class="map-btn" data-map="gate"><svg width="54" height="54" viewBox="0 0 54 54"><rect x="3" y="13" width="48" height="28" rx="9" fill="none" stroke="#ffd166" stroke-width="3"/><path d="M27 13v9M27 32v9" stroke="#ffd166" stroke-width="3"/><circle cx="10" cy="19" r="3" fill="#5ee6ff"/><circle cx="44" cy="35" r="3" fill="#5ee6ff"/><circle cx="10" cy="35" r="3" fill="#ff7ad9"/><circle cx="44" cy="19" r="3" fill="#ff7ad9"/></svg><span>포탈 당구대</span></div>
   <div class="map-btn" data-map="fort"><svg width="54" height="54" viewBox="0 0 54 54"><circle cx="27" cy="27" r="23" fill="none" stroke="#ffd166" stroke-width="3"/><path d="M15 21l6-6M33 15l6 6M39 33l-6 6M21 39l-6-6" stroke="#ffd166" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="27" r="4" fill="#ff8f70"/></svg><span>요새</span></div>`);
document.querySelectorAll('.map-btn').forEach(btn => {
  if (!['lab', 'gate', 'fort'].includes(btn.dataset.map)) return;
  btn.addEventListener('click', () => {
    document.querySelectorAll('.map-btn').forEach(b => b.classList.toggle('sel', b === btn));
    mapKey = btn.dataset.map;
    if (net === 'host') netSend({t: 'config', map: mapKey, mode: gameMode});
  });
});
document.querySelector('#rules .rules').insertAdjacentHTML('beforeend',
  `<section class="rule-sec"><h4>🔥 연쇄 보너스</h4><ul>
     <li>한 샷에 공을 <b>2개 이상</b> 차지하면 <b>보너스 샷</b>으로 한 번 더 쏩니다 (보너스 샷에서는 다시 얻지 못함).</li></ul></section>
   <section class="rule-sec"><h4>🧩 보드 장치</h4><ul>
     <li><b>변신 장판</b> — 지나가는 공의 속성을 장판의 속성으로 바꿉니다. 내 공도, 상대 공도, 중립 공도 바뀝니다.</li>
     <li><b>포탈</b> — 같은 색 포탈로 들어가면 반대쪽에서 같은 방향·속도로 나옵니다.</li>
     <li><b>나무 벽</b> — 쿠션처럼 공을 튕겨 냅니다.</li></ul></section>`);

/* ============================================================
   7. 묘수 문제집
   공: [x, y, 속성(0 묵 ✊ / 1 찌 ✌️ / 2 빠 ✋), 종류]
       종류 — 'me' 내 공 · 생략 시 목표 · 'trap' 함정(목표 아님) · 'bomb' 폭탄
   par: 별 셋 기준 수 · maxShots: 허용 수 · sol: 검증된 기준 풀이 [공 번호, 각도°, 힘]
============================================================ */
const STUDY_TIERS = ['기초 · 상성', '벽과 쿠션', '변신 장판', '포탈과 범퍼', '묘수 · 종합'];
const studies = [
  // ── 1단원 기초 · 상성 ──
  {title: '첫 수', tier: 0, tag: '상성', par: 1,
   balls: [[-260, 30, 0, 'me'], [140, -50, 1], [40, 115, 2, 'trap']],
   desc: '묵으로 찌를 얻으세요. 붉은 점선 테두리의 빠는 함정 — 닿으면 묵을 빼앗깁니다.',
   question: '묵은 무엇을 이기고, 무엇에게 질까요?',
   hint: '오른쪽 위의 찌를 향해 곧게 쏘세요. 조준선 끝의 원이 초록색이면 이기는 충돌, 빨간색이면 지는 충돌입니다.',
   review: '묵은 찌를, 찌는 빠를, 빠는 묵을 이깁니다. 이긴 공이 진 공을 내 편으로 만듭니다.',
   sol: [[0, 348.75, 3.8]]},
  {title: '이어 치기', tier: 0, tag: '연쇄', par: 1,
   balls: [[-300, 60, 0, 'me'], [-110, 20, 1], [110, -70, 2], [0, 130, 2, 'trap']],
   desc: '한 수로 찌와 빠를 모두 얻으세요.',
   question: '묵은 빠를 이길 수 없습니다. 빠는 누가 잡아야 할까요?',
   hint: '찌의 왼쪽 아래를 맞혀 찌가 오른쪽 위의 빠로 굴러가게 하세요. 노란 화살표가 맞은 공이 갈 방향입니다.',
   review: '얻은 공은 곧바로 내 공격수가 됩니다. 공은 맞은 자리의 반대쪽으로 굴러갑니다.',
   sol: [[0, 350.25, 3.8]]},
  {title: '순서를 바꾸는 수', tier: 0, tag: '순서', par: 1,
   balls: [[-300, 0, 2, 'me'], [-90, 50, 0], [120, -40, 1]],
   desc: '빠 하나로 묵과 찌를 모두 얻으세요.',
   question: '빠가 찌에 닿으면 어떻게 될까요? 찌를 이길 공은 무엇일까요?',
   hint: '묵의 왼쪽 아래를 맞혀 묵을 얻고, 그 묵이 오른쪽 위의 찌로 굴러가게 하세요. 빠는 찌에 닿으면 안 됩니다.',
   review: '직접 이길 수 없는 공은 이길 수 있는 공에게 맡깁니다. 빠 → 묵 → 찌의 순서가 답입니다.',
   sol: [[0, 20.25, 3.8]]},
  {title: '함정도 내 편', tier: 0, tag: '수순', par: 3,
   balls: [[-300, 0, 0, 'me'], [-100, -100, 1], [100, 0, 2, 'trap'], [300, 60, 0]],
   desc: '세 수 안에 찌와 묵을 얻으세요. 멀리 있는 묵은 묵으로 잡을 수 없습니다.',
   question: '묵을 이기는 공은 빠뿐입니다. 판 위에 빠가 어디 있나요?',
   hint: '① 묵으로 찌를 얻습니다. ② 그 찌로 빠 함정을 칩니다 — 찌가 이기므로 함정이 내 공이 됩니다. ③ 얻은 빠로 묵을 잡습니다.',
   review: '함정은 그 함정에게 지는 공에게만 위험합니다. 이기는 공으로 치면 함정도 내 공격수가 됩니다.',
   sol: [[0, 333.5, 2], [1, 98, 2], [2, 347.75, 3.2]]},
  // ── 2단원 벽과 쿠션 ──
  {title: '쿠션 한 번', tier: 1, tag: '쿠션', par: 1,
   balls: [[-300, 100, 0, 'me'], [250, 100, 1]], walls: [[0, -40, 0, 220]],
   desc: '벽 너머의 찌를 얻으세요.',
   question: '곧은 길은 벽이 막고 있습니다. 벽 위쪽으로 넘어가려면 무엇을 이용해야 할까요?',
   hint: '위쪽 쿠션을 한 번 맞혀 벽 위를 넘어 내려가게 하세요. 조준선이 꺾이는 모습을 보며 각도를 맞추고, 힘은 넉넉하게.',
   review: '쿠션에 들어간 각도만큼 반대로 튀어 나옵니다. 막힌 길은 쿠션이 열어 줍니다.',
   sol: [[0, 312.5, 4.4]]},
  {title: '뒤에서 치기', tier: 1, tag: '쿠션 · 연쇄', par: 1,
   balls: [[-100, -170, 2, 'me'], [190, 60, 1], [270, 60, 0]],
   desc: '한 수로 묵과 찌를 모두 얻으세요. 빠는 찌에 닿으면 빼앗깁니다.',
   question: '묵을 얻은 뒤 그 묵이 찌 쪽으로 굴러가려면, 묵의 어느 쪽을 맞혀야 할까요?',
   hint: '오른쪽 쿠션을 먼저 맞히고 돌아오며 묵의 오른쪽을 치세요. 묵이 왼쪽으로 밀려 바로 옆의 찌를 잡습니다.',
   review: '공은 맞은 반대쪽으로 굴러갑니다. 연쇄의 방향이 거꾸로라면 쿠션으로 돌아가 뒤에서 칩니다.',
   sol: [[0, 19.75, 4.4]]},
  {title: '문지기', tier: 1, tag: '수순', par: 3,
   balls: [[-320, 0, 0, 'me'], [-180, -120, 1], [40, 0, 2], [250, 90, 1]],
   walls: [[40, -220, 40, -50], [40, 50, 40, 220]],
   desc: '세 수 안에 모든 공을 얻으세요. 문을 지키는 빠는 묵으로 건드릴 수 없습니다.',
   question: '문지기 빠를 이길 공은 무엇이고, 지금 어디에 있나요?',
   hint: '① 묵으로 왼쪽 위의 찌를 약하게 쳐서 얻습니다. ② 그 찌로 문지기 빠를 잡습니다. ③ 열린 문으로 묵을 보내 안쪽의 찌를 잡습니다.',
   review: '길을 막는 공은 장애물이 아니라 다음 공격수입니다. 누가 누구를 잡을지 순서를 먼저 정하세요.',
   sol: [[0, 319.25, 2], [1, 74.5, 3.2], [0, 21, 3.8]]},
  {title: '엇갈린 짝', tier: 1, tag: '쿠션 · 선택', par: 2,
   balls: [[-300, -110, 0, 'me'], [-300, 110, 1, 'me'], [300, -110, 2], [300, 110, 1]],
   walls: [[-60, 0, 440, 0]],
   desc: '두 수 안에 빠와 찌를 얻으세요. 눈앞의 상대는 서로 잘못된 짝입니다.',
   question: '묵이 이길 상대와 찌가 이길 상대는 각각 벽 건너편에 있습니다. 왼쪽 틈으로 어떻게 넘어갈까요?',
   hint: '위의 묵은 아래쪽 쿠션을 한 번 맞혀 아래 칸의 찌로, 아래의 찌는 위쪽 쿠션을 맞혀 위 칸의 빠로 보내세요.',
   review: '눈앞의 공이 항상 내 상대는 아닙니다. 이길 수 있는 짝을 먼저 찾고, 쿠션으로 길을 만듭니다.',
   sol: [[0, 33.75, 4.4], [1, 326.25, 4.4]]},
  // ── 3단원 변신 장판 ──
  {title: '옷 갈아입기', tier: 2, tag: '장판', par: 1,
   balls: [[-300, 0, 0, 'me'], [60, 0, 0], [200, -60, 1]], zones: [[-120, 0, 2]],
   desc: '한 수로 묵과 찌를 모두 얻으세요. 장판을 지나는 공은 장판의 속성으로 바뀝니다.',
   question: '묵은 묵을 이길 수 없습니다. 묵을 이기는 속성은 무엇이고, 어디서 얻을 수 있을까요?',
   hint: '빠 장판을 지나 빠가 된 뒤 묵의 왼쪽 아래를 치세요. 얻은 묵이 오른쪽 위의 찌까지 잡습니다.',
   review: '장판을 지난 공은 장판의 속성이 됩니다. 필요한 속성은 가는 길 위에서 갈아입으세요.',
   sol: [[0, 2.5, 3.8]]},
  {title: '바꿔서 잡기', tier: 2, tag: '장판 · 수순', par: 2,
   balls: [[-300, 60, 0, 'me'], [-100, 60, 0]], zones: [[0, -40, 1]],
   desc: '두 수 안에 묵을 얻으세요. 같은 속성끼리는 튕기기만 합니다.',
   question: '장판은 내 공만 바꾸는 것이 아닙니다. 목표가 장판을 지나면 어떻게 될까요?',
   hint: '① 목표의 왼쪽 아래를 쳐서 찌 장판 쪽으로 밀어 보내세요 — 목표가 찌로 바뀝니다. ② 묵으로 그 찌를 잡습니다.',
   review: '이길 수 없다면 상대를 바꿉니다. 비기는 충돌도 공을 밀어 보내는 훌륭한 수입니다.',
   sol: [[0, 8.75, 3.8], [0, 266.25, 3.2]]},
  {title: '저주받은 관문', tier: 2, tag: '장판 · 쿠션', par: 2,
   balls: [[-300, 0, 0, 'me'], [220, 0, 1], [105, -140, 0]],
   walls: [[0, -220, 0, -85], [0, 85, 0, 220]], zones: [[0, 0, 2, 60]],
   desc: '두 수 안에 묵과 찌를 얻으세요. 관문을 지나는 공은 모두 빠가 됩니다.',
   question: '빠가 된 공이 찌를 만나면 집니다. 관문 너머에서 빠가 이길 수 있는 공은 무엇일까요?',
   hint: '① 아래쪽 쿠션을 맞혀 비스듬히 관문을 지나 오른쪽 위의 묵을 잡으세요. ② 얻은 묵으로 찌를 잡습니다.',
   review: '정면의 찌는 미끼였습니다. 장판이 나를 무엇으로 바꾸는지 먼저 읽고, 그 속성이 이길 상대를 고르세요.',
   sol: [[0, 52.75, 3.5], [2, 72.25, 3.2]]},
  {title: '장판의 가장자리', tier: 2, tag: '장판 · 쿠션', par: 1,
   balls: [[-300, 0, 2, 'me'], [175, 0, 0]], zones: [[150, 0, 0]],
   desc: '묵 장판 위에 걸쳐 있는 묵을 얻으세요.',
   question: '정면으로 다가가면 닿기 전에 장판을 밟아 묵이 됩니다. 장판을 밟지 않고 닿을 수 있는 쪽은 어디일까요?',
   hint: '아래쪽(또는 위쪽) 쿠션을 맞혀 비스듬히 돌아와, 장판 밖으로 나와 있는 목표의 옆면을 치세요.',
   review: '같은 공이라도 어느 쪽에서 치느냐에 따라 결과가 달라집니다. 장판의 경계를 읽으세요.',
   sol: [[0, 37.25, 4.4]]},
  // ── 4단원 포탈과 범퍼 ──
  {title: '들어간 방향 그대로', tier: 3, tag: '포탈', par: 1,
   balls: [[-150, -20, 0, 'me'], [220, -130, 1], [380, -130, 2, 'trap']],
   walls: [[150, -220, 150, -40], [150, -40, 440, -40]], portals: [[250, 100, 300, -130]],
   desc: '막힌 방 안의 찌를 얻으세요. 포탈은 들어간 방향 그대로 공을 내보냅니다.',
   question: '방 안의 찌는 포탈의 왼쪽, 빠 함정은 오른쪽에 있습니다. 왼쪽으로 나오려면 어느 방향으로 들어가야 할까요?',
   hint: '오른쪽 쿠션을 먼저 맞히고, 돌아오는 길에 아래 포탈로 들어가세요. 왼쪽으로 들어갔으니 방 안에서도 왼쪽으로 나와 찌를 칩니다.',
   review: '포탈은 위치만 바꾸고 방향과 속도는 그대로 둡니다. 나올 방향을 정한 뒤 들어갈 방향을 거꾸로 계산하세요.',
   sol: [[0, 9.25, 4.4]]},
  {title: '도미노', tier: 3, tag: '포탈 · 연쇄', par: 1,
   balls: [[-300, 100, 0, 'me'], [200, -170, 0], [270, -170, 2], [340, -170, 1]],
   walls: [[60, -120, 440, -120]], portals: [[100, 100, 400, -170]],
   desc: '한 수로 통로 안의 세 공을 모두 얻으세요.',
   question: '묵 → 찌 → 빠 → 묵. 연쇄가 이어지려면 통로의 어느 쪽 끝에서 시작해야 할까요? 그쪽으로 가는 길은?',
   hint: '포탈로 들어가면 통로의 오른쪽 끝에서 나옵니다. 쿠션에 튕겨 돌아오며 찌를 치면 찌 → 빠 → 묵이 차례로 넘어갑니다.',
   review: '통로 입구에서 치면 같은 묵끼리 튕길 뿐입니다. 연쇄는 첫 공을 이길 수 있는 쪽에서 시작해야 합니다.',
   sol: [[0, 0, 3.8]]},
  {title: '둥근 쿠션', tier: 3, tag: '범퍼 · 쿠션', par: 1, map: 'circle', bumpers: [[0, 0]],
   balls: [[-220, 0, 0, 'me'], [220, 0, 1], [261, 57, 2], [-190, -190, 2, 'trap']],
   desc: '원형 당구대입니다. 범퍼 뒤에 숨은 찌와 빠를 한 수로 얻으세요.',
   question: '가운데 범퍼가 곧은 길을 막습니다. 둥근 쿠션은 공을 어디로 돌려보낼까요?',
   hint: '오른쪽 위로 쏘아 위쪽 쿠션을 한 번 맞히세요. 대칭으로 내려와 찌를 치고, 찌가 바로 뒤의 빠까지 잡습니다.',
   review: '둥근 쿠션에서도 들어간 각과 나오는 각은 같습니다. 가운데를 기준으로 대칭을 그려 보세요.',
   sol: [[0, 306.5, 4.4]]},
  {title: '변장 택배', tier: 3, tag: '장판 · 포탈', par: 2,
   balls: [[-250, 60, 0, 'me'], [330, -110, 0], [-250, -120, 1]],
   walls: [[200, -220, 200, -40], [200, -40, 440, -40]], zones: [[-40, 60, 2, 60]], portals: [[20, 60, 250, -130]],
   desc: '두 수 안에 찌와 방 안의 묵을 얻으세요.',
   question: '방 안의 묵을 이기려면 빠가 되어야 합니다. 그런데 빠가 되고 나면 찌는 누가 잡을까요?',
   hint: '① 먼저 묵인 채로 위의 찌를 잡습니다. ② 그다음 빠 장판을 지나 포탈로 들어가면, 빠가 된 채로 방 안에 나와 묵을 잡습니다.',
   review: '한 번 갈아입으면 되돌릴 수 없습니다. 지금의 속성으로 할 일을 먼저 끝내세요.',
   sol: [[0, 270, 2], [0, 3.25, 3.8]]},
  // ── 5단원 묘수 · 종합 ──
  {title: '끊긴 연쇄', tier: 4, tag: '장판 · 자리 잡기', par: 2,
   balls: [[-320, 0, 0, 'me'], [-160, 0, 1], [160, 0, 2], [220, 0, 0]], zones: [[0, 0, 0]],
   desc: '두 수 안에 찌, 빠, 묵을 모두 얻으세요.',
   question: '찌를 정면으로 밀면 묵 장판을 지나 묵이 되고, 빠를 만나 빼앗깁니다. 장판을 피해 빠에게 가는 길은?',
   hint: '① 찌의 아래쪽을 비스듬히, 약하게 쳐서 위쪽으로 빼 두세요. ② 그 찌로 장판을 비껴 빠를 치면, 빠가 바로 뒤의 묵까지 잡습니다.',
   review: '곧은 길이 가장 빠른 길은 아닙니다. 첫 수는 공을 얻는 동시에 다음 수의 자리를 잡는 수입니다.',
   sol: [[0, 12.25, 2], [1, 30.75, 3.2]]},
  {title: '뒷문', tier: 4, tag: '장판 · 포탈', par: 1,
   balls: [[-330, -60, 1, 'me'], [300, 60, 2], [10, 60, 1]],
   walls: [[120, 0, 440, 0], [120, 120, 440, 120]], zones: [[150, 60, 0, 60]], portals: [[-150, -60, 390, 60]],
   desc: '한 수로 통로 안의 빠와 그 앞의 찌를 모두 얻으세요.',
   question: '통로 입구의 장판을 밟으면 묵이 되어 빠에게 집니다. 장판을 밟지 않고 통로 안으로 들어갈 길이 있을까요?',
   hint: '오른쪽으로 곧게 쏘아 포탈에 들어가세요. 통로 안쪽에서 나와 빠를 뒤에서 잡고, 밀려난 빠는 장판을 지나 묵이 되어 찌까지 잡습니다.',
   review: '나에게 불리한 장판도 방향이 바뀌면 유리해집니다. 정문이 막혔다면 뒷문을 찾으세요.',
   sol: [[0, 0, 3.8]]},
  {title: '삼연쇄 읽기', tier: 4, tag: '연쇄 · 선택', par: 1,
   balls: [[-250, -90, 0, 'me'], [-250, 0, 1, 'me'], [-250, 90, 2, 'me'], [250, -84, 2], [250, -20, 0], [250, 44, 1]],
   desc: '한 수로 세로로 늘어선 세 공을 모두 얻으세요. 내 공은 셋, 별 셋의 기회는 한 번.',
   question: '빠 → 묵 → 찌. 위에서 아래로 넘어가는 연쇄입니다. 맨 위의 빠를 위에서 누를 수 있는 내 공은 무엇일까요?',
   hint: '가운데의 찌를 고르세요. 위쪽 쿠션을 한 번 맞혀 내려오며 맨 위 빠의 윗부분을 치면, 빠 → 묵 → 찌가 차례로 넘어갑니다.',
   review: '어느 공으로, 어느 방향에서 시작하느냐가 전부입니다. 연쇄의 흐름을 끝에서부터 거꾸로 읽으세요.',
   sol: [[1, 330.25, 4.4]]},
  {title: '마지막 묘수', tier: 4, tag: '종합', par: 3,
   balls: [[-340, 120, 0, 'me'], [-200, 120, 1], [300, 140, 2], [330, -130, 0], [400, -130, 1]],
   walls: [[200, -220, 200, -40], [200, -40, 440, -40], [150, 40, 150, 220]], portals: [[395, 130, 250, -130]],
   desc: '세 수 안에 네 공을 모두 얻으세요. 묵 → 찌 → 빠 → 묵 → 찌, 공격수를 이어 가야 합니다.',
   question: '방 안의 묵은 빠만, 벽 뒤의 빠는 찌만 잡을 수 있습니다. 찌가 벽을 넘어가려면 어디에 서 있어야 할까요?',
   hint: '① 찌의 아래쪽을 비스듬히 쳐서 위쪽으로 올려 보내세요. ② 그 찌로 벽 위를 넘어 빠를 잡습니다. ③ 빠를 오른쪽 포탈로 보내면 방 안에서 묵을 치고, 묵이 찌까지 잡습니다.',
   review: '상성의 고리를 따라 공격수를 바꾸고, 자리 잡기와 포탈로 막힌 길을 엽니다. 지금까지의 모든 수가 한 판에 모였습니다.',
   sol: [[0, 12.5, 2.6], [1, 19.25, 4.4], [2, 53.5, 3.8]]},
];
MISSIONS.splice(0, MISSIONS.length, ...studies.map(m => ({map: 'rect', maxShots: m.par + 1, ...m})));
const STUDY_KEY = 'rps_studies_v4';        // 새 문제집은 기록을 따로 둔다 (이전 기록은 건드리지 않음)
let studyHints = 0, studyUndos = 0, studyHistory = [], studyDemo = null, studyDemoTimer = null;

buildMissionBalls = function(){
  for (const [x, y, attr, kind] of MISSIONS[currentMission].balls){
    balls.push({x: CX + x, y: CY + y, vx: 0, vy: 0, owner: kind === 'me' ? 0 : NEUTRAL,
                attr: kind === 'bomb' ? -1 : attr, bomb: kind === 'bomb', obstacle: kind === 'trap',
                blocker: false, protUntil: 0});
  }
};
function studyProgress(){ try{ return JSON.parse(localStorage.getItem(STUDY_KEY) || '{}') || {}; }catch(e){ return {}; } }
getMissionStar = function(i){ return Math.min(3, Math.max(0, Number(studyProgress()[i]) || 0)); };
saveMissionStar = function(i, s){
  if (studyDemo) return;                    // 풀이 재생은 기록하지 않는다
  try{ const p = studyProgress(); p[i] = Math.max(getMissionStar(i), s); localStorage.setItem(STUDY_KEY, JSON.stringify(p)); }catch(e){}
};
missionsCleared = function(){ return MISSIONS.filter((_, i) => getMissionStar(i) > 0).length; };
getTotalStars = () => MISSIONS.reduce((s, _, i) => s + getMissionStar(i), 0);
// ★★★ 기준 수 안에 도움 없이 · 기준 수 초과 -1 · 힌트/되돌리기 -1 · 수순 힌트 -2
calcMissionStars = function(){
  const m = MISSIONS[currentMission];
  let s = 3;
  if (m && shotCount > m.par) s--;
  if (studyHints >= 2) s -= 2; else if (studyHints || studyUndos) s--;
  return Math.max(1, s);
};

/* ---------- 메뉴 · 목록 ---------- */
document.getElementById('menu-main').insertAdjacentHTML('afterbegin',
  '<div class="studio-intro"><strong>작은 판 위에서, 최선의 한 수.</strong>상성을 읽고, 공을 잇고, 장판과 포탈을 이용해 판을 뒤집으세요.</div><button class="big-btn" id="open-studies">묘수풀이 시작하기 →</button>');
document.getElementById('open-studies').onclick = () => { enterSingle(); setSingleTab('mission'); };
document.querySelector('.sub').textContent = '묵 · 찌 · 빠의 상성으로 풀어가는 한 판';
document.querySelector('#btn-single small').textContent = '난이도를 골라 컴퓨터와 연습';
document.querySelector('#btn-single b').textContent = '자유 대전';
document.querySelector('[data-tab="mission"]').textContent = '묘수 문제집';
document.getElementById('tier-tabs').insertAdjacentHTML('beforeend', '<button class="tier-tab" data-tier="4" type="button"></button>');
document.querySelector('#tier-tabs [data-tier="4"]').onclick = () => { activeTier = 4; renderMissions(); };
document.querySelectorAll('#tier-tabs [data-tier]').forEach((b, i) => b.textContent = ['전체', ...STUDY_TIERS][i]);
document.getElementById('mission-panel').insertAdjacentHTML('afterbegin',
  `<div class="studio-intro"><strong>한 문제, 하나의 발견</strong>파란 공은 내 공 · 회색은 목표 · 붉은 테두리는 함정(목표 아님)<br>
   ★★★ 기준 수 안에 스스로 해결 · 수를 넘기거나 힌트·되돌리기를 쓰면 별이 줄어듭니다.<br>
   막히면 💡 힌트 → 수순 힌트 → 풀이 재생 순서로 도움을 받을 수 있습니다.</div>`);
document.getElementById('turn-msg').insertAdjacentHTML('afterend', '<div id="study-status" role="status"></div>');
document.getElementById('mission-quick-bar').insertAdjacentHTML('afterbegin',
  '<button class="mquick-btn" id="study-undo" type="button">↶ <span class="mq-txt">한 수 되돌리기</span></button>');

const STUDY_LABEL = ['묵', '찌', '빠'];
function studyPreview(m){
  const vs = MAPS[m.map].verts().map(p => [p.x - CX, p.y - CY]);
  const xs = vs.map(p => p[0]), ys = vs.map(p => p[1]);
  const x0 = Math.min(...xs) - 20, y0 = Math.min(...ys) - 20, w = Math.max(...xs) - x0 + 20, h = Math.max(...ys) - y0 + 20;
  let s = `<svg class="position-preview" viewBox="${x0} ${y0} ${w} ${h}" aria-hidden="true"><polygon points="${vs.map(p => p[0].toFixed(0) + ',' + p[1].toFixed(0)).join(' ')}" fill="#173a2a" stroke="#759365" stroke-width="6" stroke-linejoin="round"/>`;
  for (const [x, y, a, r] of m.zones || []) s += `<circle cx="${x}" cy="${y}" r="${r || ZONE_R}" fill="${ZONE_COLOR[a]}" fill-opacity=".4" stroke="${ZONE_COLOR[a]}" stroke-width="3" stroke-dasharray="8 6"/>`;
  (m.portals || []).forEach(([a, b, c, d], i) => { for (const [x, y] of [[a, b], [c, d]]) s += `<circle cx="${x}" cy="${y}" r="${PORTAL_R}" fill="#07101a" stroke="${PORTAL_COLOR[i % 3]}" stroke-width="5"/>`; });
  for (const [x, y] of m.bumpers || []) s += `<circle cx="${x}" cy="${y}" r="${BUMPER_R}" fill="#b8862e" stroke="#ffe9b0" stroke-width="3"/>`;
  for (const [a, b, c, d] of m.walls || []) s += `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#9a6a3c" stroke-width="${WALL_T * 2}" stroke-linecap="round"/>`;
  for (const [x, y, a, kind] of m.balls){
    s += `<circle cx="${x}" cy="${y}" r="24" fill="${kind === 'me' ? '#4bacc9' : kind === 'bomb' ? '#33383d' : '#b3bdb0'}" stroke="${kind === 'trap' || kind === 'bomb' ? '#ef6f5e' : '#e3eed8'}" stroke-width="5"${kind === 'trap' ? ' stroke-dasharray="7 5"' : ''}/>`;
    s += `<text x="${x}" y="${y + 9}" text-anchor="middle" font-size="26" font-weight="700" fill="#101b18">${kind === 'bomb' ? '' : STUDY_LABEL[a]}</text>`;
  }
  return s + '</svg>';
}
renderMissions = function(){
  document.getElementById('mp-progress-txt').textContent = `해결 ${missionsCleared()} / ${MISSIONS.length}`;
  document.getElementById('mp-total-stars').textContent = `★ ${getTotalStars()} / ${MISSIONS.length * 3}`;
  document.getElementById('mp-bar-fill').style.width = `${missionsCleared() / MISSIONS.length * 100}%`;
  document.querySelectorAll('#tier-tabs .tier-tab').forEach(b => b.classList.toggle('sel', String(activeTier) === b.dataset.tier));
  const grid = document.getElementById('mission-grid');
  grid.innerHTML = MISSIONS.map((m, i) => activeTier !== 'all' && m.tier !== activeTier ? '' :
    `<button class="mission-btn${getMissionStar(i) ? ' done' : ''}" data-m="${i}"><div class="m-top"><span class="m-num">문제 ${String(i + 1).padStart(2, '0')} · ${STUDY_TIERS[m.tier]}</span><span class="m-tag">${m.tag} · ${m.par}수</span></div>${studyPreview(m)}<div class="m-title">${m.title}</div><div class="m-desc">${m.desc}</div><div class="m-bottom"><span class="m-stars">${starString(getMissionStar(i))}</span><span>${getMissionStar(i) ? '다시 풀기 ↗' : '풀어보기 →'}</span></div></button>`).join('');
  grid.querySelectorAll('[data-m]').forEach(b => b.onclick = () => startMission(+b.dataset.m));
};

/* ---------- 진행 · 되돌리기 · 힌트 · 풀이 재생 ---------- */
function studyStatus(){
  if (!solo || currentMission < 0) return;
  const m = MISSIONS[currentMission], left = Math.max(0, m.maxShots - shotCount);
  document.getElementById('study-status').textContent = studyDemo
    ? `▶ 풀이 재생 중 — ${m.title}`
    : `${m.desc} · 기준 ${m.par}수 (남은 수 ${left}) · 남은 목표 ${missionRemainingTargets()}`;
  document.getElementById('study-undo').disabled = !!studyDemo || !studyHistory.length || phase === 'moving';
}
const baseStartMission = startMission;
startMission = function(i){
  if (!MISSIONS[i]) return;
  clearTimeout(studyDemoTimer);
  studyHints = 0; studyUndos = 0; studyHistory = []; studyDemo = null; dragging = false;
  hideMissionHint();
  document.getElementById('end').classList.add('hidden');
  baseStartMission(i);
  studyStatus();
};
window.startMission = startMission;
const baseUpdateHud = updateHud;
updateHud = function(){
  if (quiet) return;
  baseUpdateHud();
  const m = solo && MISSIONS[currentMission];
  document.getElementById('round-label').textContent = m ? STUDY_TIERS[m.tier] : 'ROUND';
  if (m) document.getElementById('round-num').textContent = `문제 ${currentMission + 1} · ${m.title}`;
  studyStatus();
};
// 쏘는 순간의 판을 기억해 두었다가 되돌린다 (풀이 재생 중에는 입력을 막는다)
cv.addEventListener('pointerdown', e => { if (studyDemo) e.stopImmediatePropagation(); }, true);
cv.addEventListener('pointerup', () => {
  if (!solo || studyDemo || phase !== 'aim' || !dragging || !selected) return;
  if (Math.hypot(selected.x - dragX, selected.y - dragY) < 14) return;
  const snapshot = {balls: balls.map(b => ({...b})), shotCount};
  queueMicrotask(() => { if (phase === 'moving'){ studyHistory.push(snapshot); studyStatus(); } });
}, true);
document.getElementById('study-undo').onclick = () => {
  if (!solo || studyDemo || phase === 'moving' || !studyHistory.length) return;
  if (phase === 'over' && document.getElementById('end').classList.contains('hidden')) return;
  const s = studyHistory.pop();
  balls = s.balls.map(b => ({...b})); shotCount = s.shotCount; studyUndos++;
  pairCool.clear(); particles = []; floaters = []; shotCaps = [0, 0]; selected = null; dragging = false; phase = 'aim';
  document.getElementById('end').classList.add('hidden');
  beginTurn(); updateHud();
};
showMissionHint = function(){
  if (!solo || currentMission < 0 || studyDemo) return;
  const m = MISSIONS[currentMission];
  studyHints = Math.max(studyHints, 1);
  document.getElementById('hint-stage-name').textContent = m.title;
  document.getElementById('hint-stage-tag').textContent = studyHints > 1 ? '2단계 · 수순' : '1단계 · 생각의 실마리';
  document.getElementById('hint-stage-body').textContent = studyHints > 1 ? m.question + '\n\n' + m.hint : m.question;
  document.getElementById('study-more-hint').hidden = studyHints > 1;
  document.getElementById('study-play').hidden = studyHints < 2;
  document.getElementById('hint-modal').classList.remove('hidden');
};
window.showMissionHint = showMissionHint;
// 기존 버튼은 옛 함수를 붙잡고 있으므로 노드를 바꿔 새 함수로 연결한다
const oldHint = document.getElementById('mquick-hint'), newHint = oldHint.cloneNode(true);
oldHint.replaceWith(newHint); newHint.onclick = showMissionHint;
document.getElementById('hint-close-btn').insertAdjacentHTML('beforebegin',
  '<button class="ghost-btn" id="study-more-hint">수순 힌트 보기 · 별 1개로 기록</button><button class="ghost-btn" id="study-play" hidden>▶ 풀이 재생 보기</button>');
document.getElementById('study-more-hint').onclick = () => { studyHints = 2; showMissionHint(); };
document.getElementById('study-play').onclick = () => {
  const i = currentMission;
  startMission(i);
  studyDemo = {step: 0}; studyHints = 2;
  studyStatus(); studyDemoNext();
};
function studyDemoNext(){
  const m = MISSIONS[currentMission], s = studyDemo && m.sol[studyDemo.step];
  if (!s || phase !== 'aim') return;
  const b = balls[s[0]], a = s[1] * Math.PI / 180, pull = s[2] / MAX_POW * MAX_PULL;
  setMsg(`▶ 풀이 재생 — ${studyDemo.step + 1}번째 수`);
  studyDemoTimer = setTimeout(() => {        // 먼저 조준하는 모습을 보여 주고
    if (!studyDemo || phase !== 'aim') return;
    selected = b; dragging = true; dragX = b.x - Math.cos(a) * pull; dragY = b.y - Math.sin(a) * pull;
    studyDemoTimer = setTimeout(() => {      // 그다음 쏜다
      if (!studyDemo || phase !== 'aim') return;
      dragging = false;
      b.vx = Math.cos(a) * s[2]; b.vy = Math.sin(a) * s[2];
      blip(90, .1, .15); phase = 'moving';
    }, 1100);
  }, 700);
}
function studyAfterShot(){
  if (studyDemo && phase === 'aim'){ studyDemo.step++; studyDemoNext(); }
}
const baseMissionEnd = setupMissionEndButtons;
setupMissionEndButtons = function(won, last){
  baseMissionEnd(won, last);
  const m = MISSIONS[currentMission], detail = document.getElementById('end-detail');
  document.querySelectorAll('.study-review').forEach(e => e.remove());
  detail.insertAdjacentHTML('afterend',
    `<div class="study-review"><b>${won ? '이 수의 의미' : '다시 읽어볼 자리'}</b><br>${won ? m.review : m.question}</div>`);
  if (studyDemo){
    document.getElementById('end-stars').classList.add('hidden');
    document.getElementById('end-title').textContent = '풀이 재생 끝';
    detail.textContent = '이제 직접 풀어 보세요.';
    document.getElementById('restart-btn').textContent = '직접 풀어보기';
    missionEndWon = false;                   // 버튼이 같은 문제를 다시 시작하도록
    return;
  }
  if (!won) return;
  const over = shotCount > m.par;
  detail.textContent = `${shotCount}수로 해결 (기준 ${m.par}수) · ${starString(calcMissionStars())}` +
    (over ? ' · 기준 수 안에 풀면 별이 늘어납니다' : '') +
    (studyHints ? ' · 힌트 사용' : '') + (studyUndos ? ' · 되돌리기 사용' : '');
  document.getElementById('end-title').textContent =
    missionsCleared() === MISSIONS.length ? '모든 묘수풀이 해결!' : `${currentMission + 1}번 문제 해결`;
  if (last) document.getElementById('restart-btn').textContent = '문제집으로';
};
document.querySelectorAll('.tab-btn,.mode-btn,.map-btn,.net-btn').forEach(el => {
  el.tabIndex = 0; el.setAttribute('role', 'button');
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); el.click(); } });
});
