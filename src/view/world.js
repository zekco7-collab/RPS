// 3D 무대 전체 — 카메라, 조명, 배경, 공, 샷 재생
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {TableMesh, S} from './tablemesh.js';
import {BallView, OWNER_COLOR} from './balls.js';
import {Fx} from './fx.js';
import {Dokkaebi} from './dokkaebi.js';
import {glowTexture} from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = k => k * k * (3 - 2 * k);
const ACT = [
  {set: '#ffffff', key: '#ffe6c4', keyI: 230, moon: '#86a8ff', moonI: 1.15, hemi: ['#6f8fd8', '#4a3020', .55], exposure: 1.12},
  {set: '#c4ffe6', key: '#fff0cc', keyI: 225, moon: '#7cf0c0', moonI: 1.0, hemi: ['#60c8a0', '#3a3420', .55], exposure: 1.10},
  {set: '#ffbcb0', key: '#ffd8b0', keyI: 235, moon: '#ff6a50', moonI: 1.2, hemi: ['#d86a70', '#402028', .60], exposure: 1.12},
];

function b64(uri) { const s = atob(uri.slice(uri.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export class World {
  constructor(canvas, art, quality) {
    this.canvas = canvas; this.art = art; this.high = quality === 'high';
    this.r = new THREE.WebGLRenderer({canvas, antialias: !this.high, powerPreference: 'high-performance'});
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(38, 1, .1, 200); this.stage = new THREE.Group(); this.scene.add(this.stage);
    this.fx = new Fx(this.scene); this.views = new Map(); this.tweens = []; this.time = 0; this.shake = 0; this.zoom = 0; this.focus = V(0, 0, 0); this.mode = 'menu'; this.blend = 0; this.act = -1; this.safe = {l: 0, r: 0, t: 0, b: 0}; this.rest = new THREE.Quaternion(); this.speed = 1; this.shakeOn = true; this.dprK = 1; this.slowFrames = 0;
    this.lights();
    if (this.high) {
      const rt = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: 4}); this.comp = new EffectComposer(this.r, rt);
      this.comp.addPass(new RenderPass(this.scene, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .5, 1.0); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    }
  }
  lights() {
    const k = this.key = new THREE.SpotLight('#fff', 300, 30, .72, .75, 2); k.position.set(1.4, 9.2, 1.6); k.castShadow = true; k.shadow.mapSize.setScalar(this.high ? 2048 : 1024); k.shadow.bias = -.0004; k.shadow.normalBias = .02; k.shadow.radius = 5; k.shadow.camera.near = 4; k.shadow.camera.far = 16;
    this.moon = new THREE.DirectionalLight('#88a', 1); this.moon.position.set(-5, 6, -7); this.hemi = new THREE.HemisphereLight('#fff', '#222', .5); this.face = new THREE.PointLight('#ffb27a', 15, 6, 1.6);
    this.scene.add(k, k.target, this.hemi); this.stage.add(this.moon, this.moon.target, this.face);
  }
  async load(progress) {
    const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), glb = n => gl.parseAsync(b64(this.art[n]), ''); let n = 0; const tick = p => p.then(v => { progress(++n / 7); return v; });
    const tex = async n => { const t = new THREE.Texture(await loadImage(this.art[n])); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const [set, dk, lan, floor, ...skies] = await Promise.all([glb('set'), glb('dokkaebi'), glb('lantern'), tex('floor'), tex('sky1'), tex('sky2'), tex('sky3')].map(tick));
    this.skies = skies; this.dkRoots = {}; for (const o of [...dk.scene.children]) if (o.name.startsWith('dk_')) this.dkRoots[o.name.slice(3)] = o;
    dk.scene.traverse(o => { if (o.isMesh) { const m = o.material; if (m.emissiveIntensity > 1) m.emissiveIntensity = 1.6; m.envMapIntensity = .55; } });
    // 배경 세트
    this.setMat = new THREE.MeshBasicMaterial({vertexColors: true}); set.scene.traverse(o => { if (o.isMesh) o.material = this.setMat; }); this.stage.add(set.scene);
    this.floorMat = new THREE.MeshBasicMaterial({map: floor}); floor.anisotropy = 8; const f = new THREE.Mesh(new THREE.PlaneGeometry(22, 22).rotateX(-Math.PI / 2), this.floorMat); f.position.y = -2.5; this.stage.add(f);
    const far = new THREE.Mesh(new THREE.RingGeometry(10.8, 60, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: '#0c1220'})); far.position.y = -2.62; this.stage.add(far); this.farMat = far.material;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 32), new THREE.MeshBasicMaterial({map: skies[0], color: '#c4c4c4', side: THREE.BackSide, depthWrite: false, fog: false})); this.sky.rotation.order = 'XYZ'; this.sky.renderOrder = -10; this.stage.add(this.sky);
    // 청사초롱
    this.lanterns = []; const gt = glowTexture(), ropes = [[V(-9.4, 1.5, -8.2), V(0, 1.75, -8.0), 5], [V(0, 1.75, -8.0), V(9.4, 1.5, -8.2), 5], [V(-9.2, 1.5, -8), V(-9.2, 1.4, 1), 4], [V(9.2, 1.5, -8), V(9.2, 1.4, 1), 4]];
    for (const [a, b, k] of ropes) {
      const at = q => { const p = a.clone().lerp(b, q); p.y -= Math.sin(q * Math.PI) * .75; return p; }, pts = [...Array(17)].map((_, i) => at(i / 16));
      this.stage.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .02, 5), new THREE.MeshBasicMaterial({color: '#1a1014'})));
      for (let i = 0; i < k; i++) { const g = new THREE.Group(), l = lan.scene.clone(); l.position.y = -.62; g.add(l); g.position.copy(at((i + .5) / k)); g.scale.setScalar(.95); const s = new THREE.Sprite(new THREE.SpriteMaterial({map: gt, color: '#ff7a3a', transparent: true, opacity: .42, blending: THREE.AdditiveBlending, depthWrite: false})); s.position.y = -.55; s.scale.setScalar(2.3); g.add(s); this.stage.add(g); this.lanterns.push(g); }
    }
    lan.scene.traverse(o => { if (o.isMesh && o.material.name === 'paper') { o.material = new THREE.MeshBasicMaterial({vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5)}); } }); for (const g of this.lanterns) g.traverse(o => { if (o.isMesh && o.material.name === 'paper') o.material = new THREE.MeshBasicMaterial({vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5)}); });
    for (const x of [-6.7, 6.7]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: gt, color: '#ffb050', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})); s.position.set(x, -.48, -4.95); s.scale.setScalar(1.9); this.stage.add(s); this.lamps = [...(this.lamps || []), s]; const c = new THREE.Mesh(new THREE.SphereGeometry(.24, 14, 10), new THREE.MeshBasicMaterial({color: new THREE.Color(2.2, 1.5, .7)})); c.position.set(x, -.48, -5.1); this.stage.add(c); }
    // 떠도는 도깨비불
    this.wisps = [...Array(12)].map((_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: this.fx.pts.material.uniforms.map.value, color: i % 3 ? '#4fd8ff' : '#8affc0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})); s.userData = {a: i * 2.4, r: 5.4 + (i % 4) * .9, h: -.6 + (i % 5) * .55, v: .08 + (i % 3) * .03}; this.stage.add(s); return s; });
    // 큐대
    const cue = this.cue = new THREE.Group(), cm = new THREE.MeshStandardMaterial({color: '#c98a3c', roughness: .3}), dm = new THREE.MeshStandardMaterial({color: '#1a0f14', roughness: .2}), wm = new THREE.MeshStandardMaterial({color: '#f4ecd8', roughness: .5}), gm = new THREE.MeshStandardMaterial({color: '#e8b346', metalness: 1, roughness: .25});
    for (const [r0, r1, L, y, m] of [[.022, .022, .05, 0, wm], [.024, .042, 2.0, 1.02, cm], [.045, .045, .05, 2.04, gm], [.045, .062, 1.3, 2.71, dm], [.064, .064, .05, 3.38, gm]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, L, 14), m); c.position.y = y + .02; c.castShadow = true; cue.add(c); }
    const hold = this.cueHold = new THREE.Group(); cue.rotation.z = -Math.PI / 2 + .20; hold.add(cue); hold.visible = false; this.scene.add(hold);
    this.setAct(0);
  }
  setAct(i) {
    if (i === this.act) return; this.act = i; const A = ACT[i], sky = this.skies[i];
    this.sky.material.map = sky; this.sky.material.needsUpdate = true; this.setMat.color.set(A.set).multiplyScalar(1.5); this.floorMat.color.set(A.set).multiplyScalar(1.35); this.farMat.color.set(['#0d1524', '#0a1c18', '#1c0c14'][i]);
    this.key.color.set(A.key); this.key.intensity = A.keyI; this.moon.color.set(A.moon); this.moon.intensity = A.moonI; this.hemi.color.set(A.hemi[0]); this.hemi.groundColor.set(A.hemi[1]); this.hemi.intensity = A.hemi[2]; this.r.toneMappingExposure = A.exposure;
    // 반사용 환경: 하늘 + 등불 판
    const e = new THREE.Scene(); e.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({map: sky, side: THREE.BackSide})));
    const panel = (x, y, z, w, h, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
    panel(2, 14, 3, 5, 5, A.key, 16); for (let k = 0; k < 9; k++) panel(-16 + k * 4, 5, -17, 1.1, 1.8, k % 2 ? '#ff5a30' : '#ff9a4a', 9); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) panel(s * 17, 5, -10 + k * 6, 1.1, 1.8, '#ff7a3a', 8);
    if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(this.r); if (this.envRT) this.envRT.dispose(); this.envRT = this.pmrem.fromScene(e, .02); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = .62;
  }
  setTable(table, act = this.act) {
    if (this.table) { this.scene.remove(this.table.g); this.table.dispose(); }
    this.tdata = table; this.table = new TableMesh(table, act, this.high); this.scene.add(this.table.g);
    this.hx = Math.max(...table.verts.map(v => v.x)) * S + .95; this.hz = Math.max(...table.verts.map(v => v.y)) * S + .95; this.fit();
  }
  setDevices(table) { this.tdata = table; this.table.setDevices(table); }
  setOpponent(id) {
    if (this.dk) this.stage.remove(this.dk.g); this.dk = null; if (!id) return;
    this.dk = new Dokkaebi(this.dkRoots[id], id); this.stage.add(this.dk.g); this.placeOpponent();
  }
  placeOpponent() { if (this.dk) { const z = -(this.portrait ? this.hx : this.hz); this.dk.g.position.set(0, .02, z - .58 * this.dk.s); this.face.position.set(.8, 3.1, z + 1.5); this.dk.tilt = this.portrait ? -.42 : -.24; }; }

  // ── 카메라 ──
  resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.high ? 2 : 1.6) * this.dprK; this.w = w; this.h = h;
    this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); if (this.comp) { this.comp.setPixelRatio(dpr); this.comp.setSize(w, h); this.bloom.setSize(w * dpr / 2, h * dpr / 2); }
    this.cam.aspect = w / h; this.fx.scale.value = h * dpr * 1.25; const p = h > w * 1.05; if (p !== this.portrait) { this.portrait = p; this.stage.rotation.y = p ? -Math.PI / 2 : 0; this.placeOpponent(); } this.fit();
  }
  setSafe(s) { this.safe = {...this.safe, ...s}; this.fit(); }
  /** 당구대와 도깨비가 HUD를 뺀 영역에 꽉 차도록 거리와 화면 이동량을 구한다 */
  fit() {
    if (!this.table || !this.w) return; const p = this.portrait, c = this.cam, yaw = p ? Math.PI / 2 : 0, pitch = (p ? 58 : 45) * Math.PI / 180; c.fov = p ? 34 : 31; c.clearViewOffset(); c.updateProjectionMatrix();
    const dir = V(-Math.sin(yaw) * Math.cos(pitch) , Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), pts = [], hx = this.hx, hz = this.hz;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pts.push(V(sx * hx, .3, sz * hz));
    if (this.tdata.round || this.tdata.verts.length === 6) { pts.length = 0; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; pts.push(V(Math.cos(a) * hx, .3, Math.sin(a) * Math.max(hz, this.tdata.round ? hx : hz))); } }
    const top = this.noOpponent ? 0 : 2.75; if (top) pts.push(...[-.8, .8].map(s => { const q = V(s, top, -(p ? hx : hz) - .7); return q.applyAxisAngle(V(0, 1, 0), p ? -Math.PI / 2 : 0); }));
    const s = this.safe, W = this.w - s.l - s.r, H = this.h - s.t - s.b, tgt = V(0, 0, 0); let dist = 14, bx = null;
    for (let i = 0; i < 14; i++) {
      c.position.copy(tgt).addScaledVector(dir, dist); c.lookAt(tgt); c.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const q of pts) { const v = q.clone().project(c); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      const k = Math.max((x1 - x0) / 2 * this.w / W, (y1 - y0) / 2 * this.h / H); dist *= k; bx = [x0, x1, y0, y1];
    }
    this.play_ = {pos: c.position.clone(), tgt, dir, dist}; const cx = (bx[0] + bx[1]) / 2, cy = (bx[2] + bx[3]) / 2;
    this.off = {x: cx * this.w / 2 - (s.l - s.r) / 2, y: -cy * this.h / 2 - (s.t - s.b) / 2};
    this.rest.setFromRotationMatrix(restMatrix(dir)); for (const v of this.views.values()) { v.rest = this.rest; }
  }
  setMode(m) { this.mode = m; }
  updateCamera(dt) {
    const c = this.cam, P = this.play_; if (!P) return; this.blend += ((this.mode === 'play' ? 1 : 0) - this.blend) * Math.min(1, dt * 2.6); const k = ease(clamp(this.blend, 0, 1)), t = this.time;
    // 메뉴: 낮은 시점에서 천천히 흔들리는 시네마틱 카메라
    const p = this.portrait, a = Math.sin(t * .12) * .16 + (p ? 0 : -.10), R = p ? 15 : 10.6, mp = V(Math.sin(a) * R, 1.75 + Math.sin(t * .17) * .2, Math.cos(a) * R), mt = V(p ? 0 : -1.5, p ? 2.3 : 1.35, -2.2); const rot = p ? -Math.PI / 2 : 0; mp.applyAxisAngle(V(0, 1, 0), rot); mt.applyAxisAngle(V(0, 1, 0), rot);
    const pos = P.pos.clone(), tgt = P.tgt.clone(); this.zoomNow = (this.zoomNow || 0) + (this.zoom - (this.zoomNow || 0)) * Math.min(1, dt * 6); this.focusNow = (this.focusNow || V(0, 0, 0)).lerp(this.focus, Math.min(1, dt * 7));
    if (this.zoomNow > .001) { pos.lerp(this.focusNow, this.zoomNow * .42); tgt.lerp(this.focusNow, this.zoomNow * .8); }
    pos.lerpVectors(mp, pos, k); tgt.lerpVectors(mt, tgt, k);
    if (this.shake > .001 && this.shakeOn) { const q = this.shake * .12; pos.x += (Math.random() - .5) * q; pos.y += (Math.random() - .5) * q; pos.z += (Math.random() - .5) * q; } this.shake *= Math.exp(-dt * 7);
    c.fov = (p ? 40 : 40) * (1 - k) + (p ? 34 : 31) * k; c.position.copy(pos); c.lookAt(tgt); c.setViewOffset(this.w, this.h, this.off.x * k, this.off.y * k, this.w, this.h); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.sky.rotation.set(0, Math.PI / 2, 0); this.sky.position.y = -10 * (1 - k) - 34 * k; this.key.shadow.autoUpdate = true;
  }
  /** 화면 좌표 → 당구대 좌표 */
  pick(px, py) { const v = V(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.cam).sub(this.cam.position), k = (.2 - this.cam.position.y) / v.y, q = this.cam.position.clone().addScaledVector(v, k); return {x: q.x / S, y: q.z / S}; }
  screen(x, y, h = .3) { const v = V(x * S, h, y * S).project(this.cam); return {x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h}; }
  opponentScreen() { if (!this.dk) return {x: this.w / 2, y: this.h * .15}; const v = V(0, 1.55 * this.dk.s, 0).applyMatrix4(this.dk.g.matrixWorld).project(this.cam); return {x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h}; }

  // ── 공 ──
  sync(balls, drop = false) {
    const ids = new Set(); let i = 0;
    for (const b of balls) {
      if (b.dead) continue; ids.add(b.id); let v = this.views.get(b.id);
      if (!v) { v = new BallView(b, this.rest); this.views.set(b.id, v); this.scene.add(v.g); if (drop) v.drop = 1 + (i++) * .10; } else { v.set(b); v.place(b.x, b.y); }
    }
    for (const [id, v] of this.views) if (!ids.has(id)) this.removeBall(id);
  }
  removeBall(id) { const v = this.views.get(id); if (!v) return; this.scene.remove(v.g); v.dispose(); this.views.delete(id); }
  clear() { for (const id of [...this.views.keys()]) this.removeBall(id); this.fx.clearAim(); this.cueHold.visible = false; }
  /** 재생·움직임을 모두 버린다. 기다리던 흐름은 그대로 잊힌다. */
  halt() { this.pb = null; this.tweens = []; this.zoom = 0; this.shake = 0; this.selected = 0; this.fx.clearAim(); this.cueHold.visible = false; }
  setFast(k) { if (this.pb) this.pb.fast = k; }
  tween(dur, fn, delay = 0) { return new Promise(ok => this.tweens.push({t: -delay, dur, fn, ok})); }
  wait(s) { return this.tween(s, () => {}); }

  showCue(b, ang, pull) { const h = this.cueHold; h.visible = true; h.position.set(b.x * S, .2, b.y * S); h.rotation.y = -ang + Math.PI; this.cue.position.x = -(b.r * S + .06 + pull * .9); this.cue.position.x *= -1; }
  async strike(b, ang) { const x0 = this.cue.position.x; this.fx.clearAim(); await this.tween(.07, k => { this.cue.position.x = x0 + (b.r * S - x0) * k * k; }); this.tween(.28, k => { this.cue.position.x = b.r * S + k * .7; this.cueHold.position.y = .2 + k * .5; if (k >= 1) this.cueHold.visible = false; }); }

  /** 기록된 샷을 재생한다. hooks.event(e, step) */
  play(sim, hooks, shooterId) {
    const F = sim.frames, ev = sim.events, ids = sim.balls.map(b => b.id), key = [];
    const caps = ev.filter(e => (e.type === 'capture' && e.chain >= 3) || e.type === 'king'), last = caps[caps.length - 1]; for (const e of caps) if (e === last || e.chain === 3 || e.type === 'king' || e.chain % 4 === 0) key.push(e);
    const live = ev.filter(e => e.type !== 'cushion' || e.v > .8), end = live.length ? live[live.length - 1].at : 0;
    return new Promise(ok => { this.pb = {F, ev, ids, key, i: 0, s: 0, rate: 280, end, hooks, ok, shooterId, fast: 1}; });
  }
  updatePlay(dt) {
    const p = this.pb; if (!p) return; const n = p.F.length - 1; let slow = null;
    for (const e of p.key) if (p.s > e.at - 26 && p.s < e.at + 9) slow = e;
    const next = p.i < p.ev.length ? p.ev[p.i].at - p.s : 1e9; let want = 290; if (slow) want = 62; else if (p.s > p.end + 40) want = 1250; else if (next > 220) want = 640;
    want *= p.fast * this.speed; p.rate += (want - p.rate) * Math.min(1, dt * (slow ? 22 : 5)); this.zoom = slow ? 1 : 0; if (slow) this.focus.set(slow.x * S, 0, slow.y * S);
    p.s = Math.min(n, p.s + p.rate * dt); const a = Math.floor(p.s), f = p.s - a, A = p.F[a], B = p.F[Math.min(n, a + 1)];
    while (p.i < p.ev.length && p.ev[p.i].at <= p.s) { const e = p.ev[p.i++]; if (e.type === 'spawn') { const v = new BallView(e.ball, this.rest); this.views.set(e.ball.id, v); this.scene.add(v.g); } p.hooks.event(e); }
    let fastest = 0;
    for (let k = 0; k < p.ids.length; k++) {
      const v = this.views.get(p.ids[k]); if (!v || k * 2 >= A.length) continue; const x0 = A[k * 2], y0 = A[k * 2 + 1], x1 = B[k * 2], y1 = B[k * 2 + 1], jump = Math.abs(x1 - x0) + Math.abs(y1 - y0) > 40, x = jump ? x1 : x0 + (x1 - x0) * f, y = jump ? y1 : y0 + (y1 - y0) * f, d = v.roll(x, y);
      const sp = Math.hypot(x1 - x0, y1 - y0); if (sp > fastest && !jump) { fastest = sp; this.hot = v; }
      if (v.owner < 2 && sp > .55 && d > 0 && Math.random() < sp * .16 * Math.min(1, dt * 60)) this.fx.trail(x, y, v.rim.value, v.fire ? 1.5 : 1);
    }
    if (this.dk && this.hot) this.dk.look.lerp(V(this.hot.g.position.x, 0, 4), Math.min(1, dt * 4));
    if (p.s >= n) { while (p.i < p.ev.length) p.hooks.event(p.ev[p.i++]); this.pb = null; this.zoom = 0; p.ok(); }
  }
  /** 공을 도깨비불로 바꿔 도깨비에게 날린다 */
  async flyToFoe(id, delay, onHit) {
    const v = this.views.get(id); if (!v) return; const a = v.g.position.clone(), c = v.rim.value.clone(); await this.wait(delay);
    this.fx.burst(v.pos.x, v.pos.y, c, 12, 1.6, .22); this.removeBall(id); const b = V(0, 1.2 * (this.dk ? this.dk.s : 1), .5); if (this.dk) b.applyMatrix4(this.dk.g.matrixWorld); const side = (Math.random() - .5) * 3;
    await this.tween(.42, k => { const e = k * k * (2 - k), x = a.x + (b.x - a.x) * e + Math.sin(k * Math.PI) * side, y = a.y + (b.y - a.y) * e + Math.sin(k * Math.PI) * 1.5, z = a.z + (b.z - a.z) * e; for (let i = 0; i < 2; i++) this.fx.spawn({x: x + (Math.random() - .5) * .12, y, z: z + (Math.random() - .5) * .12, vy: .4, life: .32, size: .42, c, a: .9}); });
    this.fx.burst(b.x / S, b.z / S, c, 14, 2.6, .3, b.y); if (onHit) onHit();
  }
  hitFoe(k) { if (this.dk) this.dk.play('hurt', .7 + k * .5, k); this.shake = Math.max(this.shake, .5 + k * 1.6); }

  frame(dt) {
    dt = Math.min(dt, .05); this.time += dt; const t = this.time;
    this.tweens = this.tweens.filter(w => { w.t += dt; if (w.t < 0) return true; const k = Math.min(1, w.t / w.dur); w.fn(k); if (k >= 1) { w.ok(); return false; } return true; });
    this.updatePlay(dt); if (this.table) this.table.update(dt);
    for (const v of this.views.values()) v.update(dt, t, v.id === this.selected);
    if (this.dk) this.dk.update(dt); this.fx.update(dt);
    this.lanterns.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.1 + i * 1.7) * .07; l.rotation.x = Math.sin(t * .8 + i) * .05; });
    this.lamps.forEach((l, i) => l.material.opacity = .72 + Math.sin(t * 9 + i * 3) * .06 + Math.sin(t * 23 + i) * .04);
    for (const w of this.wisps) { const u = w.userData, a = u.a + t * u.v; w.position.set(Math.cos(a) * u.r * 1.25, u.h + Math.sin(t * .9 + u.a) * .3, Math.sin(a) * u.r - 1.5); w.scale.setScalar(.42 + Math.sin(t * 3 + u.a) * .06); w.material.opacity = .5 + .3 * Math.sin(t * 1.6 + u.a * 3); }
    this.updateCamera(dt); this.comp ? this.comp.render(dt) : this.r.render(this.scene, this.cam);
  }
  /** 느린 기기에서는 해상도를 자동으로 낮춘다 */
  adapt(raw) { if (document.hidden || raw > .5) return; this.slowFrames = raw > 1 / 38 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - .5); if (this.slowFrames > 70 && this.dprK > .55) { this.dprK *= .8; this.slowFrames = 0; this.resize(); } }
}
/** 공의 손 그림(극점)이 카메라 쪽을 보고, 그림 위쪽이 화면 위쪽을 향하게 하는 회전 */
function restMatrix(dir) { const y = dir.clone().multiplyScalar(.8).add(V(0, .45, 0)).normalize(), r = V(0, 1, 0).cross(dir).normalize(), z = r.clone().cross(y).normalize(); const x = y.clone().cross(z).normalize(); return new THREE.Matrix4().makeBasis(x, y, z); }
export {OWNER_COLOR};
