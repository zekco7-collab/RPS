// 도깨비 연기 — 부위별 노드를 용수철처럼 움직여 표정과 몸짓을 만든다
import * as THREE from 'three';

const SCALE = {kkoma: 1.02, tal: 1.12, jangseung: 1.15, bulkkun: 1.12, angae: 1.1, munjigi: 1.16, kkeopjil: 1.14, byeondeok: 1.12, gudusoe: 1.16, eoreum: 1.14, tujeon: 1.14, kim: 1.3, ssang: 1.34, wang: 1.42};
const BASE = {lean: 0, ry: 0, rz: 0, rx: 0, lid: -.75, brow: 0, browR: 0, mouth: 1, arm: 0, y: 0, sq: 0};

export class Dokkaebi {
  constructor(root, id) {
    this.id = id; this.root = root; this.g = new THREE.Group(); this.g.add(root); root.position.set(0, 0, 0); this.s = SCALE[id] || 1.1; this.g.scale.setScalar(this.s);
    this.heads = []; this.eyes = []; this.lids = []; this.brows = []; this.mouths = []; this.arms = [];
    root.traverse(o => {
      const n = o.name;
      if (/^head2?_/.test(n)) this.heads.push(o); else if (/^eye[LR]_/.test(n)) this.eyes.push(o); else if (/^lid[LR]_/.test(n)) this.lids.push(o);
      else if (/^brow[LR]_/.test(n)) { o.userData.s = n[4] === 'L' ? -1 : 1; o.userData.y = o.position.y; this.brows.push(o); } else if (/^mouth_/.test(n)) this.mouths.push(o);
      else if (/^arm[LR]_/.test(n)) { o.userData.s = n[3] === 'L' ? -1 : 1; this.arms.push(o); } else if (/^body_/.test(n)) this.body = o;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    this.cur = {...BASE}; this.vel = {}; this.t = Math.random() * 9; this.act = 'idle'; this.at = 0; this.blink = 2; this.look = new THREE.Vector3(0, 0, 4); this.enter = 1; this.up = 1; this.mood = {kkoma: .32, angae: .15, byeondeok: .2, kkeopjil: .15}[id] || 0;
  }
  play(act, dur = 1.1, k = 1) { this.act = act; this.at = 0; this.dur = dur; this.k = k; if (act === 'hurt') { this.vel.lean = -6 * k; this.vel.rz = (Math.random() - .5) * 14 * k; this.vel.sq = 5 * k; } }
  update(dt) {
    this.t += dt; this.at += dt; if (this.act !== 'idle' && this.act !== 'dead' && this.at > this.dur) this.act = 'idle';
    const t = this.t, a = this.act, T = {...BASE}, lx = Math.atan2(this.look.x, this.look.z + 4);
    T.ry = lx * .55 + Math.sin(t * .5) * .05; T.rz = Math.sin(t * .9) * .035; T.rx = (this.tilt || 0) * this.up + Math.sin(t * 1.3) * .02; T.browR = this.mood; T.y = Math.sin(t * 1.9) * .018; T.arm = Math.sin(t * 1.9) * .02;
    if (a === 'hurt') { T.lid = -1.5; T.brow = .07; T.browR = .35; T.mouth = 1.7; T.lean = -.16 * this.k; T.arm = .7 * this.k; T.rz += Math.sin(t * 26) * .06; }
    else if (a === 'laugh') { T.lid = -.18; T.brow = .05; T.mouth = 1.35 + Math.sin(t * 20) * .35; T.y = Math.abs(Math.sin(t * 10)) * .07; T.rx = -.14 + Math.sin(t * 20) * .05; T.arm = .12; }
    else if (a === 'talk') { T.mouth = 1.1 + Math.abs(Math.sin(t * 13)) * .55; T.brow = .03; T.rx += Math.sin(t * 6) * .04; }
    else if (a === 'angry') { T.lid = -.45; T.brow = -.035; T.browR = -.35; T.lean = .16; T.mouth = 1.15; T.rx = .16; }
    else if (a === 'strike') { const p = this.at / this.dur; T.lean = p < .5 ? -.10 : .30; T.arm = p < .5 ? .9 : -.25; T.browR = -.3; T.mouth = 1.4; }
    else if (a === 'dead') { T.lid = -.05; T.brow = .06; T.browR = .4; T.mouth = .7; T.lean = -.25; T.y = -Math.min(2.6, this.at * this.at * 1.7); T.rz = .25; T.arm = .5; }
    for (const k in T) { let v = this.vel[k] || 0; const st = k === 'lid' || k === 'mouth' ? 420 : 120, d = k === 'lid' || k === 'mouth' ? 32 : 13; v += ((T[k] - this.cur[k]) * st - v * d) * dt; this.cur[k] += v * dt; this.vel[k] = v; }
    const c = this.cur; this.enter = Math.max(0, this.enter - dt * 1.6);
    const e = this.enter * this.enter; this.root.position.set(0, c.y - e * 2.6, 0); this.root.rotation.x = c.lean;
    this.heads.forEach((h, i) => { h.rotation.set(c.rx, c.ry + (i ? -.12 : this.heads.length > 1 ? .12 : 0), c.rz * (i ? -1.4 : 1) + (this.heads.length > 1 ? Math.sin(t * 1.4 + i * 2) * .05 : 0)); });
    if (this.body) { const q = 1 + Math.sin(t * 1.9) * .012; this.body.scale.set(1 + c.sq * .05, q - c.sq * .05, 1); }
    this.blink -= dt; const bl = this.blink < .13 && a !== 'dead' ? Math.sin(Math.max(0, this.blink) / .13 * Math.PI) : 0; if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.4;
    for (const l of this.lids) l.rotation.x = c.lid * (1 - bl) + bl * .62;
    for (const o of this.eyes) o.rotation.set(Math.max(-.1, Math.min(.35, .16 + this.look.z * .015)), Math.max(-.4, Math.min(.4, lx * .55)), 0);
    for (const b of this.brows) { b.position.y = b.userData.y + c.brow; b.rotation.z = c.browR * -b.userData.s; }
    for (const m of this.mouths) m.scale.set(1 + (c.mouth - 1) * -.12, Math.max(.3, c.mouth), 1);
    for (const m of this.arms) m.rotation.set(-c.arm * 1.1, 0, c.arm * .35 * m.userData.s);
  }
}
