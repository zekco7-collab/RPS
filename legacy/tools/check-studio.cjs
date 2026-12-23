// 브라우저 검증: 세 HTML에서 문제집 UI, 20문제의 기준 풀이, 새 맵 대전, 연쇄 보너스를 확인한다.
// 테스트용 접근 코드(bridge)는 로컬 테스트 서버 응답에만 주입된다.
const {chromium} = require('playwright');
const fs = require('fs');
const http = require('http');
const assert = require('assert');

const PUZZLES = 20;
const FILES = ['index.html', 'rps-billiards.html', 'rps-billiards_app.html', 'puzzle-studio.css'];

const bridge = `window.studyTest = {
  missions: () => MISSIONS.map(m => ({title: m.title, par: m.par, maxShots: m.maxShots, sol: m.sol, tier: m.tier})),
  setup(i){
    solo = true; currentMission = i; mapKey = MISSIONS[i].map; setupTable();
    balls = []; buildMissionBalls(); pairCool.clear(); shotCount = 0; phase = 'aim';
  },
  // 배치 검사: 공이 테이블 밖·벽·범퍼·다른 공과 겹치지 않아야 한다
  layout(i){
    this.setup(i);
    const bad = [];
    balls.forEach((a, k) => {
      if (!pointInPoly(a.x, a.y, verts) || wallClearance(a.x, a.y, verts) < BALL_R) bad.push('ball ' + k + ' outside');
      for (const w of walls){ const q = closestOnSeg(a.x, a.y, w.ax, w.ay, w.bx, w.by); if (Math.hypot(a.x - q.x, a.y - q.y) < BALL_R + WALL_T) bad.push('ball ' + k + ' in wall'); }
      for (const u of bumpers) if (Math.hypot(a.x - u.x, a.y - u.y) < BALL_R + u.r) bad.push('ball ' + k + ' in bumper');
      balls.forEach((c, j) => { if (j > k && Math.hypot(a.x - c.x, a.y - c.y) < BALL_R * 2) bad.push('balls ' + k + ',' + j + ' overlap'); });
    });
    return bad;
  },
  // 풀이 재생. silent=false면 실제 게임과 같은 경로(효과음·연출 포함), true면 조용한 시뮬레이션 경로
  replay(i, seq, silent){
    this.setup(i);
    quiet = !!silent;
    try {
      for (const [idx, deg, pow] of seq){
        if (!balls[idx] || balls[idx].owner !== 0) return 'not-mine';
        const a = deg * Math.PI / 180;
        balls[idx].vx = Math.cos(a) * pow; balls[idx].vy = Math.sin(a) * pow;
        for (let t = 0; t < 8000 && !allStopped(); t++) physicsStep();
        pairCool.clear(); shotCount++;
        if (!countBalls(0)) return 'lost';
        if (!missionRemainingTargets()) return shotCount <= MISSIONS[i].par ? 'won' : 'too-many';
      }
      return 'open';
    } finally { quiet = false; }
  },
  prepareShot(deg = 0, pow = 1.5){
    selected = balls[0]; dragging = true;
    const pull = pow / MAX_POW * MAX_PULL, a = deg * Math.PI / 180;
    dragX = selected.x - Math.cos(a) * pull; dragY = selected.y - Math.sin(a) * pull;
  },
  settle(){ for (let t = 0; t < 8000 && !allStopped(); t++) physicsStep(); endShot(); },
  state: () => ({phase, shotCount, hints: studyHints, undos: studyUndos, history: studyHistory.length, demo: !!studyDemo, turn: cur(), turnFlip, msg: document.getElementById('turn-msg').textContent}),
  stars: () => calcMissionStars(),
  start: i => startMission(i),
  // 자유 대전을 가위바위보 없이 바로 시작
  freePlay(map, mode, level){
    solo = false; currentMission = -1; vsAI = true; netMode = 'ai'; aiLevel = level; gameMode = mode; mapKey = map;
    document.body.classList.remove('solo');
    document.getElementById('setup').classList.add('hidden');
    newGame();
    if (pickState && pickState.timer) clearInterval(pickState.timer);
    pickState = null;
    document.getElementById('pick').classList.add('hidden');
    balls[0].attr = 0; balls[1].attr = 1; firstPlayer = 0;
    for (const b of balls) b.protUntil = 0;
    beginTurn();
    if (aiTimer){ clearTimeout(aiTimer); aiTimer = null; }
    return {features: walls.length + zones.length + portalEnds.length, balls: balls.length};
  },
  async playShots(n){
    let aiShots = 0;
    for (let k = 0; k < n && phase !== 'over'; k++){
      if (phase === 'pick'){
        if (!pickState || pickState.mode !== 'kingrepick') return {end: 'pick', aiShots};
        submitPick(k % 3);
      }
      if (aiTimer){ clearTimeout(aiTimer); aiTimer = null; }
      if (phase !== 'aim') return {end: phase, aiShots};
      if (cur() === 0){
        const b = balls.find(x => x.owner === 0), a = k * 2.399;
        b.vx = Math.cos(a) * 4.2; b.vy = Math.sin(a) * 4.2; phase = 'moving';
      } else {
        aiShoot();
        const t0 = Date.now();
        while (phase === 'aim' && Date.now() - t0 < 4000) await new Promise(r => setTimeout(r, 15));
        if (phase === 'aim') return {end: 'ai-stuck', aiShots};
        aiShots++;
      }
      for (let t = 0; t < 8000 && !allStopped(); t++) physicsStep();
      if (phase === 'moving') endShot();
    }
    return {end: phase, aiShots, inside: balls.every(b => pointInPoly(b.x, b.y, verts))};
  },
  // 한 샷에 두 공을 차지하는 판을 만들어 연쇄 보너스를 확인
  bonusCase(){
    this.freePlay('rect', 'normal', 'easy');
    const mk = (x, y, owner, attr) => ({x, y, vx: 0, vy: 0, owner, attr, protUntil: 0});
    balls = [mk(200, 250, 0, 0), mk(800, 450, 1, 0), mk(300, 250, NEUTRAL, 1), mk(370, 250, NEUTRAL, 2), mk(700, 200, NEUTRAL, 0)];
    balls[0].vx = 4; phase = 'moving';
    for (let t = 0; t < 8000 && !allStopped(); t++) physicsStep();
    endShot();
    if (aiTimer){ clearTimeout(aiTimer); aiTimer = null; }
    const first = {mine: countBalls(0), turn: cur(), msg: document.getElementById('turn-msg').textContent};
    balls[0].vx = 0.5; phase = 'moving';      // 보너스 샷이 끝나면 차례가 넘어가야 한다
    for (let t = 0; t < 8000 && !allStopped(); t++) physicsStep();
    endShot();
    if (aiTimer){ clearTimeout(aiTimer); aiTimer = null; }
    return {first, turnAfter: cur()};
  },
};`;

const server = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!FILES.includes(name)){ res.writeHead(404).end(); return; }
  let body = fs.readFileSync(name, 'utf8');
  if (name.endsWith('.html')) body = body.replace('// STUDIO END', bridge + '\n// STUDIO END');
  res.setHeader('Content-Type', name.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8');
  res.end(body);
});

async function checkPage(browser, file, port){
  const mobile = file.includes('_app');
  const page = await browser.newPage({viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 900}, isMobile: mobile, hasTouch: mobile});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/${file}`);
  const T = fn => page.evaluate(fn);

  // ── 문제 목록 ──
  await page.click('#open-studies');
  assert.equal(await page.locator('.mission-btn').count(), PUZZLES);
  assert.equal(await page.locator('#tier-tabs .tier-tab').count(), 6);
  assert(await T(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow');
  await page.screenshot({path: mobile ? 'studio-mobile.png' : 'studio-desktop.png', fullPage: true});
  await page.click('#tier-tabs [data-tier="4"]');
  assert.equal(await page.locator('.mission-btn').count(), 4);
  await page.click('#tier-tabs [data-tier="all"]');

  // ── 힌트 · 별 · 재시작 ──
  await page.click('[data-m="0"]');
  assert.equal(await T(() => studyTest.stars()), 3);
  await page.click('#mquick-hint');
  assert.equal(await page.locator('#hint-stage-tag').textContent(), '1단계 · 생각의 실마리');
  assert.equal(await T(() => studyTest.stars()), 2);
  await page.click('#study-more-hint');
  assert.equal(await T(() => studyTest.stars()), 1);
  assert(await page.locator('#study-play').isVisible());
  await page.click('#hint-close-btn');
  await page.click('#mquick-restart');
  assert.equal(await T(() => studyTest.stars()), 3);

  // ── 되돌리기 ──
  const shoot = (i, deg, pow) => page.evaluate(([i, deg, pow]) => {
    if (i != null) studyTest.start(i);
    studyTest.prepareShot(deg, pow);
    document.getElementById('cv').dispatchEvent(new PointerEvent('pointerup', {pointerId: 1, pointerType: 'mouse'}));
  }, [i, deg, pow]);
  await shoot(3, 90, 1.5);
  assert.equal((await T(() => studyTest.state())).history, 1);
  await T(() => studyTest.settle());
  await page.click('#study-undo');
  assert.equal((await T(() => studyTest.state())).shotCount, 0);
  assert.equal(await T(() => studyTest.stars()), 2);

  // ── 실제 입력 경로로 1번 문제 해결 → 복기 · 저장 ──
  const missions = await T(() => studyTest.missions());
  await shoot(0, missions[0].sol[0][1], missions[0].sol[0][2]);
  await T(() => studyTest.settle());
  await page.locator('#end:not(.hidden)').waitFor();
  assert.equal(await page.locator('.study-review').count(), 1);
  assert.equal(await T(() => JSON.parse(localStorage.getItem('rps_studies_v4'))[0]), 3);
  await page.click('#mission-list-btn');
  assert.equal(await page.locator('.mission-btn.done').count(), 1);

  // ── 기준을 넘겨 풀면 별 둘 (4번: 기준 3수, 허용 4수) ──
  assert.equal(missions[3].par, 3);
  assert.equal(missions[3].maxShots, 4);

  // ── 20문제: 배치, 기준 풀이(실제 경로), 조준 오차 내성(조용한 경로) ──
  assert.equal(missions.length, PUZZLES);
  for (let i = 0; i < PUZZLES; i++){
    const m = missions[i], label = `puzzle ${i + 1} (${m.title})`;
    assert.deepEqual(await page.evaluate(i => studyTest.layout(i), i), [], label + ' layout');
    assert.equal(m.sol.length, m.par, label + ' solution length must equal par');
    assert.equal(await page.evaluate(([i, s]) => studyTest.replay(i, s, false), [i, m.sol]), 'won', label + ' reference solution');
    assert.equal(await page.evaluate(([i, s]) => studyTest.replay(i, s, true), [i, m.sol]), 'won', label + ' silent simulation differs from the real engine');
    // 마지막 수를 ±0.4° 흔들어도 풀려야 한다 (앞선 수를 흔들면 뒤의 고정 각도가 어긋나므로 마지막 수만 본다)
    for (const d of [-0.4, 0.4]){
      const seq = m.sol.map((s, j) => j === m.sol.length - 1 ? [s[0], s[1] + d, s[2]] : s);
      assert.equal(await page.evaluate(([i, s]) => studyTest.replay(i, s, true), [i, seq]), 'won', `${label} final shot is too fragile (${d}°)`);
    }
    if (i > 0) assert(m.tier >= missions[i - 1].tier, 'tiers must not go down');
  }
  console.log(file, 'reference solutions PASS');

  // ── 풀이 재생 (PC 한 번만: 실시간으로 굴러간다) ──
  if (file.startsWith('index')){
    await T(() => { localStorage.removeItem('rps_studies_v4'); studyTest.start(1); });
    await page.click('#mquick-hint');
    await page.click('#study-more-hint');
    await page.click('#study-play');
    assert((await T(() => studyTest.state())).demo);
    await page.locator('#end:not(.hidden)').waitFor({timeout: 60000});
    assert.equal(await page.locator('#end-title').textContent(), '풀이 재생 끝');
    assert.equal(await T(() => localStorage.getItem('rps_studies_v4')), null, 'demo must not save stars');
    await page.click('#restart-btn');
    assert.deepEqual(await T(() => { const s = studyTest.state(); return [s.demo, s.shotCount, s.phase]; }), [false, 0, 'aim']);
    console.log(file, 'solution replay PASS');
  }

  // ── 자유 대전: 여섯 맵에서 수읽기 AI와 몇 수 주고받기 ──
  assert.equal(await page.locator('.map-btn').count(), 6);
  for (const [map, mode, level] of [['hex', 'normal', 'normal'], ['rect', 'normal', 'hard'], ['circle', 'king', 'hard'],
                                    ['lab', 'normal', 'hard'], ['gate', 'king', 'normal'], ['fort', 'normal', 'hard']]){
    const info = await page.evaluate(a => studyTest.freePlay(...a), [map, mode, level]);
    assert.equal(info.features > 0, ['lab', 'gate', 'fort'].includes(map), map + ' features');
    const r = await page.evaluate(() => studyTest.playShots(6));
    assert(['aim', 'over', 'pick'].includes(r.end), `${map}: unexpected state ${r.end}`);
    assert(r.aiShots > 0 || r.end !== 'aim', `${map}: AI never shot`);
    if (r.inside !== undefined) assert(r.inside, `${map}: a ball left the table`);
  }
  const bonus = await T(() => studyTest.bonusCase());
  assert.equal(bonus.first.mine, 3, 'chain shot should capture two balls');
  assert.equal(bonus.first.turn, 0, 'two captures in one shot grant a bonus shot');
  assert(bonus.first.msg.includes('보너스'), 'bonus message');
  assert.equal(bonus.turnAfter, 1, 'turn passes after the bonus shot');
  console.log(file, 'free play PASS');

  assert.deepEqual(errors, []);
  console.log(file, 'UI PASS');
  await page.close();
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  try {
    for (const file of ['index.html?pc', 'rps-billiards.html?pc', 'rps-billiards_app.html']) await checkPage(browser, file, server.address().port);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; server.close(); });
