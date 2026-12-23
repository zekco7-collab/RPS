// 이펙트 — 도깨비불 입자, 충격파, 조준선
import * as THREE from 'three';
import {flameTexture, shockTexture, glowTexture} from './textures.js';
import {S} from './tablemesh.js';

const MAX = 900;
export class Fx {
  constructor(scene) {
    this.scene = scene; this.n = 0; this.p = [];
    const g = this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage); this.aCol = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.aSize = new THREE.BufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('color', this.aCol); g.setAttribute('size', this.aSize); g.setDrawRange(0, 0);
    this.scale = {value: 600};
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({uniforms: {map: {value: flameTexture()}, k: this.scale}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float k; void main(){ vC=color; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=size*k/-m.z; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC.rgb*t.a*vC.a,t.a*vC.a); }'}));
    this.pts.frustumCulled = false; this.pts.renderOrder = 8; scene.add(this.pts);
    this.shockTex = shockTexture(); this.glow = glowTexture(); this.rings = []; this.plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    // 조준선: 구슬을 늘어놓은 점선
    this.dots = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: '#fff', transparent: true, depthWrite: false, toneMapped: false}), 260);
    this.dots.count = 0; this.dots.frustumCulled = false; this.dots.renderOrder = 5; this.dots.setColorAt(0, new THREE.Color()); scene.add(this.dots);
    const mk = (geo, op = .95) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({color: '#fff', transparent: true, opacity: op, depthWrite: false, toneMapped: false})); m.visible = false; m.renderOrder = 6; scene.add(m); return m; };
    this.ghost = mk(new THREE.RingGeometry(.86, 1, 40).rotateX(-Math.PI / 2)); this.stop = mk(new THREE.RingGeometry(.8, .92, 32).rotateX(-Math.PI / 2), .5);
    this.head = mk(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(.17, 0), new THREE.Vector2(-.05, .11), new THREE.Vector2(0, 0), new THREE.Vector2(-.05, -.11)])).rotateX(-Math.PI / 2));
  }
  spawn(o) { if (this.p.length < MAX) this.p.push({x: 0, y: .2, z: 0, vx: 0, vy: 0, vz: 0, life: .6, t: 0, size: .16, drag: 2, rise: .6, c: null, a: 1, ...o}); }
  burst(x, y, color, n = 20, pow = 2.4, size = .2, h = .2) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = pow * (.3 + Math.random() * .9); this.spawn({x: x * S, y: h, z: y * S, vx: Math.cos(a) * s, vy: Math.random() * pow * .9, vz: Math.sin(a) * s, life: .35 + Math.random() * .5, size: size * (.5 + Math.random()), c, drag: 3}); }
  }
  trail(x, y, color, k = 1, h = .2) { this.spawn({x: x * S + (Math.random() - .5) * .12, y: h + Math.random() * .1, z: y * S + (Math.random() - .5) * .12, vy: .5, life: .30 + Math.random() * .25, size: .24 * k, c: color, a: .55}); }
  shock(x, y, color, size = 1.6, life = .45, h = .03) {
    const m = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial({map: this.shockTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false})); m.position.set(x * S, h, y * S); m.renderOrder = 7; this.scene.add(m); this.rings.push({m, t: 0, life, size});
  }
  flashAt(x, y, color, size = 1.6, life = .25) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({map: this.glow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false})); m.position.set(x * S, .3, y * S); m.scale.setScalar(size); m.renderOrder = 9; this.scene.add(m); this.rings.push({m, t: 0, life, size, spr: true});
  }
  /** pre: sim.previewShot 결과. tone: good | bad | even | dim */
  aim(pre, r, tone, dash = .16) {
    const col = {good: '#7dffb4', bad: '#ff6a58', even: '#ffe9b0', dim: '#d9e4ff'}[tone]; let n = 0; const M = new THREE.Matrix4(), C = new THREE.Color(col), W = new THREE.Color('#fff3d6'), D = new THREE.Color('#ffc94a');
    const line = (pts, color, size, limit = 1e9, fade = 0) => {
      let carry = dash * .6, run = 0;
      for (let i = 1; i < pts.length && n < 258; i++) {
        const a = pts[i - 1], b = pts[i]; if (b.jump) { carry = 0; continue; }
        const L = Math.hypot(b.x - a.x, b.y - a.y) * S; let d = carry;
        while (d < L && n < 258) { run += dash; if (run > limit) return; const k = d / L, s = size * (fade ? Math.max(.25, 1 - run / limit * fade) : 1); M.makeScale(s, 1, s); M.setPosition((a.x + (b.x - a.x) * k) * S, .022, (a.y + (b.y - a.y) * k) * S); this.dots.setMatrixAt(n, M); this.dots.setColorAt(n++, color); d += dash; }
        carry = d - L;
      }
    };
    line(pre.path, W, .036);
    const h = pre.hit; this.ghost.visible = !!h; this.head.visible = false; this.stop.visible = !!pre.stop && !h;
    if (this.stop.visible) { this.stop.position.set(pre.stop.x * S, .02, pre.stop.y * S); this.stop.scale.setScalar(r * S); }
    if (h) {
      this.ghost.position.set(h.x * S, .024, h.y * S); this.ghost.scale.setScalar(r * S); this.ghost.material.color.copy(C);
      if (!h.bomb && h.t) {
        const L = Math.min(150, 34 + h.tv * 34), T = pre.targetPath;
        if (T) { line(T, C, .032, 5, .7); if (pre.selfPath) line(pre.selfPath, W, .022, 2.2, .6); }
        else { line([{x: h.t.x, y: h.t.y}, {x: h.t.x + h.tx * L, y: h.t.y + h.ty * L}], C, .036); this.head.visible = true; this.head.position.set((h.t.x + h.tx * L) * S, .026, (h.t.y + h.ty * L) * S); this.head.rotation.y = -Math.atan2(h.ty, h.tx); this.head.scale.setScalar(1.25); this.head.material.color.copy(C); }
      }
    }
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true; this.dots.instanceColor.needsUpdate = true;
  }
  clearAim() { this.dots.count = 0; this.ghost.visible = this.stop.visible = this.head.visible = false; }
  update(dt) {
    const P = this.p; let n = 0;
    for (const q of P) {
      q.t += dt; if (q.t >= q.life) continue;
      const f = Math.exp(-q.drag * dt); q.vx *= f; q.vy = q.vy * f + q.rise * dt; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const k = q.t / q.life, a = q.a * (k < .15 ? k / .15 : 1 - (k - .15) / .85); this.aPos.setXYZ(n, q.x, Math.max(.03, q.y), q.z); this.aCol.setXYZW(n, q.c.r * 1.5, q.c.g * 1.5, q.c.b * 1.5, a); this.aSize.setX(n, q.size * (1 - k * .5)); P[n++] = q;
    }
    P.length = n; this.geo.setDrawRange(0, n); if (n) { this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true; }
    this.rings = this.rings.filter(r => { r.t += dt; const k = r.t / r.life; if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); return false; } const e = 1 - (1 - k) ** 3; r.spr ? r.m.scale.setScalar(r.size * (1 + e * .5)) : r.m.scale.set(r.size * e + .1, 1, r.size * e + .1); r.m.material.opacity = 1 - k; return true; });
  }
}
