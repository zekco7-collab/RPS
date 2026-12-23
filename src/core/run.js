// 원정 모드 — 도깨비 아홉을 차례로 이기는 로그라이트. 화면과 무관한 순수 규칙.
import {makeTable, isFree, edgeRoom, BALL_R, KING_R} from './table.js';
import {Sim, ball, beats, preyOf, hunterOf, ME, FOE, NEUTRAL, MAX_POW} from './sim.js';
import {Rng} from './rng.js';
import {Search, jitter} from './ai.js';
import {ENEMIES, POOLS, BOSSES, HP, RELICS, ENCHANTS, BETS, YUT} from './data.js';

export const LANTERNS = 3, LAST_STAGE = 9, MAX_DECK = 5;

export class Run {
  constructor(seed, daily = null) {
    this.seed = seed; this.daily = daily; this.rng = new Rng(seed);
    this.stage = 0; this.lanterns = LANTERNS; this.coins = 0; this.relics = []; this.used = [];
    this.deck = [0, 1, 2].map(attr => ({attr, ench: null}));
    this.stats = {shots: 0, caps: 0, chain: 0, hit: 0, total: 0};
    this.makeOffers();
  }
  static load(o) { const r = Object.assign(Object.create(Run.prototype), o); r.rng = new Rng(0); r.rng.s = o.rng; return r; }
  save() { return {...this, rng: this.rng.s}; }
  has(id) { return this.relics.includes(id); }
  get act() { return Math.floor(this.stage / 3) % 3; }
  get isBoss() { return this.stage % 3 === 2; }
  hpFor(stage = this.stage) { return stage < 9 ? HP[stage] : Math.round(HP[8] * 1.45 ** (stage - 8) / 50) * 50; }
  makeOffers() {
    if (this.stage === 0) { this.offers = ['kkoma']; return; }
    if (this.isBoss) { this.offers = [BOSSES[this.act]]; return; }
    let pool = this.stage < 9 ? POOLS[this.act] : POOLS.flat();
    const fresh = pool.filter(e => !this.used.slice(-6).includes(e));
    this.offers = this.rng.shuffle(fresh.length > 1 ? fresh : pool).slice(0, 2);
  }
  start(enemyId) { this.used.push(enemyId); return new Battle(this, enemyId); }
  /** 판을 이긴 뒤 보상 셋 */
  makeRewards() {
    const r = this.rng, out = [], taken = new Set(this.relics), late = Math.min(1, this.stage / 8);
    const relic = () => {
      const x = r.next(), rar = x < .10 + .16 * late ? 3 : x < .48 + .2 * late ? 2 : 1;
      let c = Object.keys(RELICS).filter(k => !taken.has(k) && RELICS[k].rar === rar);
      if (!c.length) c = Object.keys(RELICS).filter(k => !taken.has(k));
      if (!c.length) return null;
      const id = r.pick(c); taken.add(id); return {kind: 'relic', id};
    };
    for (let i = 0; i < 3; i++) {
      const x = r.next(); let o = null;
      if (i > 0 && x < .30) {
        const c = Object.keys(ENCHANTS).filter(k => !out.some(q => q.id === k));
        if (this.deck.some(b => !b.ench)) o = {kind: 'ench', id: r.pick(c)};
      } else if (i > 0 && x < .40 && this.deck.length < MAX_DECK && !out.some(q => q.kind === 'ball')) o = {kind: 'ball', attr: r.int(3)};
      o = o || relic() || {kind: 'coin', n: 5};
      out.push(o);
    }
    this.rewards = r.shuffle(out);
    return this.rewards;
  }
  take(o, deckIdx = 0) {
    if (o.kind === 'relic') this.relics.push(o.id);
    else if (o.kind === 'ench') this.deck[deckIdx].ench = o.id;
    else if (o.kind === 'ball') this.deck.push({attr: o.attr, ench: null});
    else if (o.kind === 'coin') this.coins += o.n;
    o.taken = true;
  }
  advance() { this.stage++; this.rewards = null; this.makeOffers(); }
}

const newScore = () => ({chips: 0, mult: 1, caps: 0, first: false, attrs: new Set(), cushChips: 0, banked: false, lost: 0, coins: 0, kings: 0});

/** 원정의 충돌 규칙. S가 없으면 점수 없이 결과만 (도깨비 차례) */
export function runRules(B, S) {
  const has = id => B.run.has(id), side = S ? ME : FOE;
  let shooterCush = 0, guard = has('gamtu');
  const score = (chips, mult, trig, id) => { S.chips += chips; S.mult += mult; if (id) trig.push(id); };

  function capture(sim, lose, win, blast) {
    const wasFoe = lose.owner === FOE, again = lose.capN > 0;
    lose.owner = ME; lose.capN = (lose.capN || 0) + 1; lose.hidden = false;
    if (!S) { sim.ev('capture', {id: lose.id, by: win ? win.id : 0, owner: ME, x: lose.x, y: lose.y, chain: 0}); return; }
    if (again) { sim.ev('capture', {id: lose.id, by: win ? win.id : 0, owner: ME, x: lose.x, y: lose.y, chain: 0, again: true}); return; }
    const k = ++S.caps, trig = [], by = win ? win.attr : -1, barren = B.forbid === lose.attr;
    const c0 = S.chips, m0 = S.mult;
    if (!barren) {
      score(10, k > 1 ? 1 : 0, trig);
      if (wasFoe) score(20, 0, trig);
      if (k === 1 && shooterCush > 0) { score(0, 1, trig, 'bank'); S.banked = true; }
      if (by === 0 && has('maetdol')) score(10, 0, trig, 'maetdol');
      if (by === 1 && has('gawi')) score(10, 0, trig, 'gawi');
      if (by === 2 && has('bojagi')) score(10, 0, trig, 'bojagi');
      if (k === 1 && has('ppul')) score(20, 0, trig, 'ppul');
      if (k === 2 && has('garakji')) score(0, 2, trig, 'garakji');
      if (k >= 4 && has('bangul')) score(25, 0, trig, 'bangul');
      if (win && win.ench === 'bulssi') score(0, 1, trig, 'bulssi');
      S.attrs.add(lose.attr);
    } else trig.push('forbid');
    if (win && win.ench === 'geumchil') { S.coins++; trig.push('geumchil'); }
    sim.ev('capture', {id: lose.id, by: win ? win.id : 0, owner: ME, x: lose.x, y: lose.y, chain: k, chips: S.chips, mult: S.mult, dc: S.chips - c0, dm: S.mult - m0, trig, blast});
    if (has('buk') && win) { lose.vx *= 1.35; lose.vy *= 1.35; }
    if (k === 1 && has('bangmangi')) { sim.ev('shock', {x: lose.x, y: lose.y, r: 130}); sim.blast(lose.x, lose.y, 130, 3.4, lose); }
    if (win && win.ench === 'bunsin' && !win.split) {
      win.split = true;
      const sp = Math.max(1.6, Math.hypot(win.vx, win.vy)), a = Math.atan2(win.vy, win.vx) + (win.vx === 0 && win.vy === 0 ? 1.2 : .75);
      sim.spawn(ball(win.x + Math.cos(a) * 6, win.y + Math.sin(a) * 6, win.attr, ME, {vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, temp: true, r: win.r, m: win.m}));
    }
    if (win && win.ench === 'dungap') { win.attr = lose.attr; sim.ev('attr', {id: win.id, attr: win.attr, x: win.x, y: win.y}); }
  }

  return {
    S,
    cushion(sim, b) {
      if (!S || b.owner !== ME) return;
      if (b === sim.shooter && !S.caps) shooterCush++;
      if (has('kkwaenggwari') && S.cushChips < 40) { S.cushChips += 4; S.chips += 4; sim.ev('chips', {id: b.id, dc: 4, chips: S.chips, mult: S.mult, trig: ['kkwaenggwari'], x: b.x, y: b.y}); }
    },
    blasted(sim, bomb, b) { if (S && has('hwaro') && b.owner !== ME && !b.king) { b.shell = false; capture(sim, b, null, true); } },
    battle(sim, a, b) {
      for (const [q, o] of [[a, b], [b, a]]) if (q.hidden && o.owner !== NEUTRAL) { q.hidden = false; sim.ev('reveal', {id: q.id}); }
      if (a.owner === b.owner) return;
      if (a.attr === b.attr) {
        const mine = a.owner === ME ? a : b.owner === ME ? b : null, other = mine === a ? b : a;
        if (S && mine && has('geoul') && !other.king) { other.attr = preyOf(mine.attr); sim.ev('attr', {id: other.id, attr: other.attr, x: other.x, y: other.y, trig: ['geoul']}); }
        return;
      }
      const [win, lose] = beats(a.attr, b.attr) ? [a, b] : [b, a];
      if (lose.king) {                                   // 대장 공은 빼앗기지 않는다. 내 공이 이기면 큰 피해
        if (win.owner !== ME || lose.kingHit === sim) return;
        lose.kingHit = sim; const at = lose.attr; lose.attr = hunterOf(lose.attr);
        if (S) { S.kings++; S.chips += 40; S.mult += 1; }
        sim.ev('king', {id: lose.id, attr: lose.attr, was: at, x: lose.x, y: lose.y, chips: S && S.chips, mult: S && S.mult, dc: 40, dm: 1});
        return;
      }
      if (win.owner === ME) {
        if (lose.shell) { lose.shell = false; sim.ev('shell', {id: lose.id, x: lose.x, y: lose.y}); return; }
        capture(sim, lose, win); return;
      }
      if (lose.owner === ME) {
        if (guard && lose.core && S) { guard = false; sim.ev('guard', {id: lose.id, x: lose.x, y: lose.y, trig: ['gamtu']}); return; }
        if (S && lose.core) S.lost++;
        lose.owner = win.owner;
        sim.ev('lost', {id: lose.id, by: win.id, owner: win.owner, core: !!lose.core, x: lose.x, y: lose.y});
        return;
      }
      if (win.owner === FOE && side === FOE && !lose.shell) { lose.owner = FOE; lose.hidden = false; sim.ev('capture', {id: lose.id, by: win.id, owner: FOE, x: lose.x, y: lose.y, chain: 0}); }
      else if (lose.owner === FOE) { lose.owner = NEUTRAL; sim.ev('lost', {id: lose.id, by: win.id, owner: NEUTRAL, x: lose.x, y: lose.y}); }
    },
  };
}

const WALL_SETS = [
  [[-60, -60, -60, 60], [150, -150, 150, -40]], [[-150, 90, -20, 90], [60, -110, 190, -110]], [[0, -130, 90, -40], [-90, 40, 0, 130]],
  [[120, -70, 120, 70], [-130, -160, -130, -60]], [[-190, -60, -90, -60], [90, 60, 190, 60]], [[-40, -120, -40, -20], [70, 20, 70, 130]], [[0, -60, 0, 60], [230, -60, 230, 60]],
];

export class Battle {
  constructor(run, enemyId) {
    this.run = run; this.id = enemyId; this.enemy = ENEMIES[enemyId]; this.mods = this.enemy.mods; this.rng = run.rng;
    this.max = this.hp = run.hpFor(); this.turn = 0; this.kingTurn = 0; this.raged = false;
    this.maxShots = (this.mods.shots || 5) + (run.has('hopae') ? 1 : 0); this.shots = this.maxShots;
    this.want = this.mods.n || 10; this.maxPow = MAX_POW * (run.has('jipsin') ? 1.25 : 1);
    this.rec = {lost: 0, banks: 0, best: 0, bestDmg: 0, tri: false}; this.undoLeft = run.has('horibyeong') ? 1 : 0; this.prev = null;
    const keys = Object.keys(BETS).filter(k => run.stage > 0 || k === 'noloss');
    this.bet = this.rng.pick(keys);
    this.setTable(true); this.balls = []; this.placeCore(); this.placeKings(); this.rollTurn();
    if (this.mods.bombs) this.addBombs(this.mods.bombs);
    if (run.has('hwaro')) this.addBombs(2);
    this.refill();
  }
  get over() { return this.hp <= 0; }
  mine() { return this.balls.filter(b => !b.dead && b.owner === ME); }
  usable() { return this.mine().filter(b => !b.frozen); }

  setTable(first) {
    const m = this.mods, ex = {}, balls = this.balls || [];
    if (!first && !m.walls && !m.zones) return false;
    if (m.portals) ex.portals = [[-330, -120, 330, 120], [-330, 120, 330, -120]];
    if (m.walls) ex.walls = this.rng.pick(WALL_SETS);
    if (m.zones) { const a0 = this.rng.range(0, 6.28), R = 165; ex.zones = [0, 1, 2].map(k => [Math.cos(a0 + k * 2.094) * R, Math.sin(a0 + k * 2.094) * R, k, 46]); ex.bumpers = [[0, 0]]; }
    const t = makeTable(this.enemy.map, ex);
    if (!first) for (const b of balls) {                 // 공과 겹치는 배치면 이번에는 그대로 둔다
      if (b.dead) continue;
      for (const w of t.walls) { const dx = w.bx - w.ax, dy = w.by - w.ay, k = Math.max(0, Math.min(1, ((b.x - w.ax) * dx + (b.y - w.ay) * dy) / (dx * dx + dy * dy))); if (Math.hypot(b.x - w.ax - dx * k, b.y - w.ay - dy * k) < b.r + 9) return false; }
      for (const z of t.zones) if (Math.hypot(b.x - z.x, b.y - z.y) < z.r + 4) return false;
    }
    this.table = t; return true;
  }
  spot(test, gap = 14, r = BALL_R) {
    const t = this.table;
    for (let g = gap; g >= 0; g -= 4) for (let k = 0; k < 160; k++) {
      const x = this.rng.range(-430, 430), y = this.rng.range(-345, 345);
      if (edgeRoom(t, x, y) > 0 && test(x, y) && isFree(t, x, y, this.balls, g, r)) return {x, y};
    }
    return null;
  }
  placeCore() {
    this.balls = this.balls.filter(b => !b.core && !b.guest && !b.dead);
    const n = this.run.deck.length, sx = -this.table.spawnX;
    this.run.deck.forEach((d, i) => {
      let x = sx, y = (i - (n - 1) / 2) * 74;
      const r = d.ench === 'geoin' ? 29 : BALL_R;
      if (!isFree(this.table, x, y, this.balls, 6, r)) { const q = this.spot(X => X < sx + 170, 10, r); if (q) ({x, y} = q); }
      this.balls.push(ball(x, y, d.attr, ME, {core: true, deck: i, ench: d.ench, r, m: d.ench === 'soetmul' ? 2.4 : d.ench === 'geoin' ? 1.5 : 1}));
    });
  }
  placeKings(n = this.mods.king || 0) {
    for (let i = 0; i < n; i++) {
      const y = n === 2 ? (i ? 85 : -85) : 0; let q = {x: this.table.spawnX - 10, y};
      if (!isFree(this.table, q.x, q.y, this.balls, 6, KING_R)) q = this.spot(X => X > 60, 8, KING_R) || q;
      this.balls.push(ball(q.x, q.y, this.rng.int(3), FOE, {king: true, r: KING_R, m: 1.5}));
    }
  }
  addBombs(n) { for (let i = 0; i < n; i++) { const q = this.spot(() => true, 24); if (q) this.balls.push(ball(q.x, q.y, -1, NEUTRAL, {bomb: true})); } }
  rollTurn() {
    if (this.mods.forbid) this.forbid = this.turn === 0 ? this.rng.int(3) : (this.forbid + 1 + this.rng.int(2)) % 3;
    if (this.run.has('yut')) { let x = this.rng.next(); this.yut = YUT.find(y => (x -= y[2]) < 0) || YUT[0]; }
  }
  /** 중립 공을 채운다. 가까이 붙은 공끼리는 연쇄가 이어지는 순서로 놓는다. */
  refill() {
    const added = [], neu = () => this.balls.filter(b => !b.dead && b.owner === NEUTRAL && !b.bomb), R = this.rng;
    let guard = 40;
    while (neu().length < this.want && guard--) {
      const left = this.want - neu().length, size = Math.min(left, 1 + R.int(3));
      let q = this.spot((x, y) => this.balls.every(b => b.dead || b.owner !== ME || Math.hypot(b.x - x, b.y - y) > 85), 16);
      if (!q) break;
      let attr = R.int(3);
      const cnt = [0, 1, 2].map(a => neu().filter(b => b.attr === a).length), low = cnt.indexOf(Math.min(...cnt)); if (cnt[low] < 2) attr = low;
      const dir = R.range(0, Math.PI * 2);
      for (let k = 0; k < size && q; k++) {
        const b = ball(q.x, q.y, attr, NEUTRAL, {hidden: R.next() < (this.mods.fog || 0), shell: R.next() < (this.mods.shell || 0)});
        this.balls.push(b); added.push(b);
        attr = preyOf(attr); let nx = null;
        for (let tr = 0; tr < 12 && !nx; tr++) { const a = dir + R.range(-.7, .7), d = R.range(56, 92), x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d; if (isFree(this.table, x, y, this.balls, 6)) nx = {x, y}; }
        q = nx;
      }
    }
    return added;
  }
  snapshot() { return {hp: this.hp, shots: this.shots, turn: this.turn, kingTurn: this.kingTurn, raged: this.raged, forbid: this.forbid, yut: this.yut, table: this.table, coins: this.run.coins, rec: {...this.rec}, stats: {...this.run.stats}, balls: this.balls.map(b => ({...b}))}; }
  undo() {
    if (!this.prev || !this.undoLeft) return false;
    const {coins, stats, ...s} = this.prev; Object.assign(this, s); this.run.coins = coins; this.run.stats = stats; this.prev = null; this.undoLeft--; return true;
  }

  /** 한 수. {sim, S, finals, dmg, post[]} — post는 화면이 차례로 보여 줄 뒷일.
   *  이어서 aftermath(res)를 끝까지 돌려야 다음 수를 칠 수 있다 (화면은 재생하는 동안 조금씩 나눠 돌린다). */
  fire(id, vx, vy) {
    this.prev = this.snapshot();
    const S = newScore(), run = this.run, finals = [], post = [], lastShot = this.shots === 1;
    if (run.has('yeopjeon') && run.coins > 0) { S.chips += Math.min(30, run.coins); finals.push({id: 'yeopjeon', pre: true, dc: Math.min(30, run.coins)}); }
    const sim = new Sim(this.table, this.balls, runRules(this, S), true).shoot(id, vx, vy).run();
    this.balls = sim.balls.filter(b => !b.dead); this.shots--; this.turn++;
    if (S.caps || S.kings) {
      if (run.has('yut')) { S.mult += this.yut[1]; finals.push({id: 'yut', dm: this.yut[1], note: this.yut[0]}); }
      if (run.has('buchae') && S.attrs.size === 3) { S.mult *= 2; finals.push({id: 'buchae', x: 2}); }
      if (run.has('gat') && lastShot) { S.mult *= 2; finals.push({id: 'gat', x: 2}); }
      if (run.has('yeouiju')) { S.mult *= 1.5; finals.push({id: 'yeouiju', x: 1.5}); }
    } else S.chips = 0;
    const dmg = Math.round(S.chips * S.mult), st = run.stats, rec = this.rec;
    this.hp = Math.max(0, this.hp - dmg); run.coins += S.coins;
    st.shots++; st.caps += S.caps; st.chain = Math.max(st.chain, S.caps); st.hit = Math.max(st.hit, dmg); st.total += dmg;
    rec.lost += S.lost; rec.banks += S.banked ? 1 : 0; rec.best = Math.max(rec.best, S.caps); rec.bestDmg = Math.max(rec.bestDmg, dmg); if (S.attrs.size === 3) rec.tri = true;
    // 잡은 공 거두기
    let keep = null;
    if (run.has('siltarae')) { const e = [...sim.events].reverse().find(v => v.type === 'capture' && v.owner === ME && v.chain); keep = e && this.balls.find(b => b.id === e.id && b.owner === ME && !b.core); }
    const cash = this.balls.filter(b => b.owner === ME && !b.core && b !== keep);
    this.balls = this.balls.filter(b => !cash.includes(b)); if (keep) keep.guest = true;
    for (const b of this.balls) { b.capN = 0; b.split = false; b.kingHit = null; }
    post.push({type: 'cash', ids: cash.map(b => b.id), guest: keep ? keep.id : 0});
    post.push({type: 'damage', dmg, hp: this.hp});
    const res = {sim, S, finals, dmg, post};
    if (this.over) res.won = this.settle();
    res.shotId = id;
    return res;
  }
  *aftermath(res) {
    if (res.won) return;
    if (this.mods.king && this.mine().length && this.shots > 0) yield* this.foeTurn(res.post);
    if (!this.mine().some(b => b.core) || this.shots <= 0) { this.burn(res); return; }
    this.nextTurn(res.shotId, res.post);
  }
  finish(res) { for (const _ of this.aftermath(res)); return res; }
  nextTurn(shotId, post) {
    const m = this.mods;
    for (const b of this.balls) b.frozen = false;
    if (m.freeze && this.mine().length > 1) { const b = this.balls.find(q => q.id === shotId && q.owner === ME); if (b) { b.frozen = true; post.push({type: 'freeze', id: b.id}); } }
    if (m.rage && !this.raged && this.hp <= this.max / 2) { this.raged = true; const n0 = this.balls.length; this.placeKings(1); post.push({type: 'rage', balls: this.balls.slice(n0)}); }
    if (m.rotate) { const ch = this.balls.filter(b => b.owner === NEUTRAL && !b.bomb && !b.core); ch.forEach(b => b.attr = preyOf(b.attr)); if (ch.length) post.push({type: 'rotate', list: ch.map(b => ({id: b.id, attr: b.attr}))}); }
    if (this.setTable(false)) post.push({type: 'table', table: this.table});
    if (m.bombs) this.addBombs(Math.max(0, m.bombs - this.balls.filter(b => b.bomb).length));
    this.refill(); this.rollTurn();
    post.push({type: 'refill'});
  }
  *foeTurn(post) {
    const mk = () => runRules(this, null), rnd = () => this.rng.next();
    const kings = this.balls.filter(b => b.king); if (!kings.length) return;
    const who = kings[this.kingTurn++ % kings.length];
    const pool = this.balls.map(b => ({...b, frozen: b.owner === FOE && b.king && b.id !== who.id}));
    const evalShot = s => { let v = 0; for (const b of s.balls) { if (b.dead) continue; if (b.core && b.owner !== ME) v += 12; if (b.owner === FOE && !b.king) v += 2; } for (const e of s.events) if (e.type === 'king') v -= 6; return v + rnd(); };
    const best = new Search(this.table, pool, FOE, mk, evalShot, rnd, 36, MAX_POW);
    while (!best.done) { best.step(); yield; }
    if (!best.best) return;
    const shot = jitter(best.best, rnd, .07, .12), before = this.balls.map(b => ({...b}));
    const sim = new Sim(this.table, this.balls, mk(), true).shoot(shot.id, shot.vx, shot.vy).run();
    this.balls = sim.balls.filter(b => !b.dead); this.rec.lost += sim.events.filter(e => e.type === 'lost' && e.core).length;
    for (const b of this.balls) { b.capN = 0; b.kingHit = null; if (b.owner === ME && !b.core && !b.guest) b.owner = NEUTRAL; }
    post.push({type: 'foe', sim, shot, before});
  }
  /** 수가 다하거나 공을 모두 빼앗기면 등불 하나를 태우고, 깎은 기세는 그대로 이어 간다. */
  burn(res) {
    this.run.lanterns--; this.prev = null; const why = this.shots <= 0 ? 'shots' : 'balls';
    if (this.run.lanterns <= 0) { res.dead = why; res.post.push({type: 'burn', why, left: 0}); return res; }
    this.balls = this.balls.filter(b => b.king || (b.owner === NEUTRAL && !b.core));
    this.placeCore(); this.shots = this.maxShots; this.nextTurn(0, res.post);
    res.post.push({type: 'burn', why, left: this.run.lanterns});
    return res;
  }
  settle() {
    const run = this.run, r = this.rec, lines = [];
    const add = (label, n) => { if (n > 0) { lines.push([label, n]); run.coins += n; } };
    add('판돈', 3 + (this.enemy.boss ? 4 : 0) + (this.mods.coin || 0)); add('남은 수', this.shots);
    if (run.has('jumeoni')) add('복주머니', 3);
    const ok = {chain4: r.best >= 4, tri: r.tri, noloss: r.lost === 0, bank2: r.banks >= 2, quick: this.shots >= 2, half: r.bestDmg >= this.max / 2}[this.bet];
    if (ok) add('곁내기', BETS[this.bet].coin);
    return {lines, bet: this.bet, betOk: ok, final: run.stage === LAST_STAGE - 1};
  }
}
