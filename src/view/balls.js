// 공 하나의 겉모습: 굴러가는 회전, 주인 표시 고리, 껍질·얼음·왕관
import * as THREE from 'three';
import {ballTexture, ringTexture, ATTR_COLOR} from './textures.js';
import {S} from './tablemesh.js';

export const OWNER_COLOR = ['#62f7c4', '#c98bff', '#9aa6bd'];
let mySide = 0;
/** 온라인 손님(1번)에게도 자기 공이 초록으로 보이게 한다 */
export const setSide = s => { mySide = s; };
export const ownerColor = o => OWNER_COLOR[o < 2 ? o ^ mySide : 2];
const UP = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3();
let R = null;

function hemiGeometry() {            // 위·아래 반구가 같은 원판 그림을 쓰는 구
  const pos = [], uv = [], idx = [], N = 22, M = 44;
  for (const s of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      const th = i / N * Math.PI / 2, ph = j / M * Math.PI * 2, x = Math.sin(th) * Math.cos(ph), z = Math.sin(th) * Math.sin(ph);
      pos.push(x, s * Math.cos(th), z); uv.push(.5 + i / N * .497 * Math.cos(ph), .5 - s * i / N * .497 * Math.sin(ph));
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = base + i * (M + 1) + j, b = a + M + 1; s > 0 ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function res() {
  if (R) return R;
  R = {geo: hemiGeometry(), tex: new Map(), ring: ringTexture(9), solid: ringTexture(1), plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    shell: new THREE.IcosahedronGeometry(1, 1), ice: new THREE.IcosahedronGeometry(1, 0),
    shellMat: new THREE.MeshStandardMaterial({color: '#a7c65a', roughness: .35, transparent: true, opacity: .62, flatShading: true}),
    iceMat: new THREE.MeshStandardMaterial({color: '#c8f0ff', roughness: .08, metalness: .1, transparent: true, opacity: .5, flatShading: true, emissive: '#3aa0e0', emissiveIntensity: .25}),
    gold: new THREE.MeshStandardMaterial({color: '#f0b944', roughness: .22, metalness: 1}), band: new THREE.MeshStandardMaterial({color: '#c9a05c', roughness: .3, metalness: 1})};
  const n = 5;
  R.crown = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(.55, .5, .28, 24, 1, true), R.gold); ring.material.side = THREE.DoubleSide; R.crown.add(ring);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = new THREE.Mesh(new THREE.ConeGeometry(.17, .42, 4), R.gold); k.position.set(Math.cos(a) * .52, .30, Math.sin(a) * .52); R.crown.add(k); const j = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), new THREE.MeshStandardMaterial({color: '#e2402c', roughness: .2})); j.position.set(Math.cos(a) * .52, .55, Math.sin(a) * .52); R.crown.add(j); }
  return R;
}
function getTex(kind, ench) { const k = kind + '|' + (ench === 'geumchil' ? ench : ''); const r = res(); if (!r.tex.has(k)) r.tex.set(k, ballTexture(kind, ench)); return r.tex.get(k); }

export class BallView {
  constructor(b, rest) {
    const r = res(); this.id = b.id; this.g = new THREE.Group(); this.rest = rest; this.r = b.r * S; this.spin = 0; this.drop = 0; this.scale = 1; this.alive = true;
    this.rim = {value: new THREE.Color('#000')}; this.rimK = {value: 0}; this.flash = {value: 0};
    this.mat = new THREE.MeshStandardMaterial({roughness: .16, metalness: 0, envMapIntensity: 1.1});
    this.mat.onBeforeCompile = sh => {
      sh.uniforms.uRim = this.rim; sh.uniforms.uRimK = this.rimK; sh.uniforms.uFlash = this.flash;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK; uniform float uFlash;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rf = pow(1. - max(0., dot(normalize(vViewPosition), normal)), 2.4); totalEmissiveRadiance += uRim * rf * uRimK + diffuseColor.rgb * uFlash;');
    };
    this.mat.customProgramCacheKey = () => 'ball';
    this.mesh = new THREE.Mesh(r.geo, this.mat); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.scale.setScalar(this.r); this.mesh.quaternion.copy(rest); this.g.add(this.mesh);
    this.ring = new THREE.Mesh(r.plane, new THREE.MeshBasicMaterial({map: r.ring, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})); this.ring.renderOrder = 3; this.g.add(this.ring);
    this.pos = {x: b.x, y: b.y}; this.lx = b.x; this.ly = b.y; this.calm = 1; this.set(b); this.place(b.x, b.y);
  }
  set(b) {
    const r = res();
    this.attr = b.attr; this.owner = b.owner; this.data = b;
    this.mat.map = getTex(b.bomb ? 'bomb' : b.hidden ? 'fog' : b.attr, b.ench); this.mat.metalness = b.ench === 'soetmul' ? .55 : 0; this.mat.roughness = b.ench === 'soetmul' ? .28 : .16;
    const own = b.owner < 2, col = b.trap ? '#ff4a3a' : b.guest ? '#ffd45a' : ownerColor(b.owner);
    this.rim.value.set(col); this.baseRim = own ? (b.owner !== mySide ? 1.5 : 1.15) : b.trap ? .8 : .12;
    this.ring.material.color.set(col); this.ringOn = own || b.trap ? (b.trap ? .8 : 1) : 0; this.ring.material.map = b.owner === mySide && !b.guest ? r.solid : r.ring;
    this.toggle('shell', !!b.shell, () => new THREE.Mesh(r.shell, r.shellMat), 1.16); this.toggle('ice', !!b.frozen, () => new THREE.Mesh(r.ice, r.iceMat), 1.45);
    if (b.king && !this.crown) { this.crown = r.crown.clone(); this.crown.scale.setScalar(this.r * .82); this.crown.position.y = this.r * 1.02; this.g.add(this.crown); }
    if (b.ench === 'bulssi') this.fire = true;
  }
  toggle(k, on, mk, s) { if (on && !this[k]) { this[k] = mk(); this[k].scale.setScalar(this.r * s); this[k].castShadow = false; this.g.add(this[k]); } else if (!on && this[k]) { this.g.remove(this[k]); this[k] = null; } }
  place(x, y) { this.pos.x = x; this.pos.y = y; this.g.position.set(x * S, this.r, y * S); this.ring.position.y = -this.r + .014; }
  /** 이동한 만큼 굴린다 */
  roll(x, y) {
    const dx = (x - this.pos.x) * S, dy = (y - this.pos.y) * S, d = Math.hypot(dx, dy);
    if (d > 1e-5 && d < .6) { tmpV.set(dy / d, 0, -dx / d); tmpQ.setFromAxisAngle(tmpV, d / this.r); this.mesh.quaternion.premultiply(tmpQ); }
    this.place(x, y); return d;
  }
  update(dt, t, selected) {
    // 느려질수록 손 그림이 서서히 카메라를 향해 선다. 멈춘 뒤에 홱 돌지 않는다
    const sp = Math.hypot(this.pos.x - this.lx, this.pos.y - this.ly) / Math.max(dt, .001); this.lx = this.pos.x; this.ly = this.pos.y;
    this.calm += (Math.max(0, 1 - sp / 70) - this.calm) * Math.min(1, dt * 5);
    if (this.calm > .02) {
      const q = this.mesh.quaternion, a = tmpQ.copy(this.rest); if (Math.abs(q.dot(a)) < .72) { tmpQ.multiply(FLIP); if (Math.abs(q.dot(tmpQ)) < Math.abs(q.dot(this.rest))) tmpQ.copy(this.rest); }
      q.slerp(tmpQ, Math.min(1, dt * 6 * this.calm * this.calm));
    }
    const k = selected ? 1.18 + .08 * Math.sin(t * 6) : 1; this.selK = (this.selK || 1) + (k - (this.selK || 1)) * Math.min(1, dt * 12);
    const rs = this.r * 3.5 * this.selK * (this.ringOn ? 1 : .001); this.ring.scale.set(rs, 1, rs); this.ring.rotation.y = t * (selected ? 1.6 : .5); this.ring.material.opacity = this.ringOn * (selected ? 1 : .72);
    this.rimK.value += ((this.baseRim * (selected ? 1.7 : 1)) - this.rimK.value) * Math.min(1, dt * 6); this.flash.value = Math.max(0, this.flash.value - dt * 3.2);
    if (this.drop > 0) { this.drop = Math.max(0, this.drop - dt * 2.6); const e = this.drop, h = e > .35 ? (e - .35) / .65 : 0; this.g.position.y = this.r + h * h * 3.4 + (e <= .35 ? Math.sin((.35 - e) / .35 * Math.PI) * .12 * (e / .35) : 0); this.g.visible = e < 1; }
    if (this.shell) this.shell.rotation.y = t * .3;
    if (this.crown) { this.crown.rotation.y = t * .6; this.crown.position.y = this.r * 1.04 + Math.sin(t * 2) * .015; }
  }
  dispose() { this.mat.dispose(); this.ring.material.dispose(); }
}
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
export {ATTR_COLOR, UP};
