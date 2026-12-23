// 당구대 — 어떤 다각형이든 단면을 쓸어(sweep) 자개 테두리 당구대로 만든다. 1단위 = 100px
import * as THREE from 'three';
import {najeonTexture, feltTexture, zoneTexture, taegeukTexture, woodTexture, glowTexture} from './textures.js';

export const S = .01;
export const FELTS = [['#1c5a4e', '#8fe0c0', '#0b2a24'], ['#2a3f78', '#a8c4ff', '#101a3a'], ['#5a2148', '#ffb0d8', '#260a1e']];
export const PORTAL_COLORS = [['#5ee6ff', '#1a4cff'], ['#ff8ad4', '#a01aff']];

/** profile: [[바깥쪽 거리, 높이], ...] */
function sweep(verts, profile, uLen = 2.4) {
  const n = verts.length, P = verts.map(v => new THREE.Vector2(v.x * S, v.y * S)), en = [];
  let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a.x * b.y - b.x * a.y; }
  const sg = area > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) { const d = P[(i + 1) % n].clone().sub(P[i]).normalize(); en.push(new THREE.Vector2(d.y * sg, -d.x * sg)); }
  const vn = P.map((_, i) => { const a = en[(i + n - 1) % n], b = en[i], m = a.clone().add(b).normalize(); return {m, k: 1 / Math.max(.4, m.dot(b)), smooth: a.dot(b) > .93}; });
  const len = [0]; for (let i = 0; i < n; i++) len.push(len[i] + P[i].distanceTo(P[(i + 1) % n]));
  const rep = Math.max(1, Math.round(len[n] / uLen)) / len[n], pos = [], nor = [], uv = [], idx = [];
  for (let s = 0; s + 1 < profile.length; s++) {
    const [d0, h0] = profile[s], [d1, h1] = profile[s + 1], q = new THREE.Vector2(d1 - d0, h1 - h0).normalize(), no = -q.y, nh = q.x;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, base = pos.length / 3;
      for (const [k, u] of [[i, len[i]], [j, len[i + 1]]]) for (const [d, h, v] of [[d0, h0, 0], [d1, h1, 1]]) {
        const w = vn[k], o = w.m, f = w.smooth ? w.m : en[i];
        pos.push(P[k].x + o.x * w.k * d, h, P[k].y + o.y * w.k * d); nor.push(f.x * no, nh, f.y * no); uv.push(u * rep, v);
      }
      sg > 0 ? idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3) : idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

let shared = null;
function mats(high) {
  if (shared) return shared;
  const Phys = high ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, coat = high ? {clearcoat: 1, clearcoatRoughness: .12} : {};
  const ds = {side: THREE.DoubleSide};
  shared = {
    felt: FELTS.map(c => new THREE.MeshStandardMaterial({map: feltTexture(...c), roughness: .96, metalness: 0})),
    cushion: FELTS.map(c => new THREE.MeshStandardMaterial({color: new THREE.Color(c[0]).multiplyScalar(1.25), roughness: .9, ...ds})),
    inlay: new Phys({map: najeonTexture(), roughness: .3, metalness: .05, ...coat, ...(high ? {iridescence: .55, iridescenceIOR: 1.6} : {}), ...ds}),
    lacquer: new Phys({color: '#140c12', roughness: .28, ...coat, ...ds}),
    red: new Phys({color: '#7a1c18', roughness: .35, ...coat, ...ds}),
    brass: new THREE.MeshStandardMaterial({color: '#e2ab48', roughness: .24, metalness: 1, ...ds}),
    wood: new THREE.MeshStandardMaterial({map: woodTexture(), roughness: .6}),
    shade: new THREE.MeshBasicMaterial({color: '#000', transparent: true, depthWrite: false, vertexColors: false}),
    taegeuk: new THREE.MeshStandardMaterial({map: taegeukTexture(), roughness: .5}),
    zone: [0, 1, 2].map(a => new THREE.MeshStandardMaterial({map: zoneTexture(a), transparent: true, roughness: .8, emissive: '#fff', emissiveMap: zoneTexture(a), emissiveIntensity: .45, depthWrite: false})),
    glow: glowTexture(),
  };
  return shared;
}

const PORTAL_FRAG = `varying vec2 vUv; uniform float t; uniform vec3 a; uniform vec3 b;
void main(){ vec2 p=(vUv-.5)*2.; float r=length(p); if(r>1.) discard; float an=atan(p.y,p.x); float s=.5+.5*sin(an*3.+8./(r+.25)-t*3.);
vec3 c=mix(b,a,s*(1.-r*.4)); c=mix(vec3(.01,.0,.04),c,smoothstep(.05,.75,r)); c+=a*smoothstep(.80,.97,r)*1.6; gl_FragColor=vec4(c,smoothstep(1.,.95,r)); }`;

export class TableMesh {
  constructor(table, act, high) {
    this.g = new THREE.Group(); this.m = mats(high); this.act = act; this.pads = []; this.portals = []; this.bumpers = []; this.walls = []; this.time = {value: 0};
    const M = this.m, add = (geo, mat, cast) => { const o = new THREE.Mesh(geo, mat); o.receiveShadow = true; o.castShadow = !!cast; this.g.add(o); return o; };
    const v = table.verts, sh = new THREE.Shape(v.map(p => new THREE.Vector2(p.x * S, -p.y * S)));
    const fg = new THREE.ShapeGeometry(sh); fg.rotateX(-Math.PI / 2); const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3.4, uv.getY(i) / 3.4);
    add(fg, M.felt[act]);
    add(sweep(v, [[0, 0], [-.005, .13], [0, .21], [.05, .28], [.24, .315]]), M.cushion[act], true);
    add(sweep(v, [[.24, .30], [.24, .345], [.29, .345], [.29, .30]]), M.brass);
    add(sweep(v, [[.29, .335], [.84, .335]], 2.95), M.inlay, true);
    add(sweep(v, [[.84, .30], [.84, .35], [.89, .35], [.90, .30]]), M.brass);
    add(sweep(v, [[.90, .33], [.97, .27], [.99, .10], [.94, -.02]]), M.lacquer, true);
    add(sweep(v, [[.94, -.02], [.95, -.06], [.90, -.09]]), M.brass);
    add(sweep(v, [[.90, -.09], [.84, -.50], [.60, -.62], [.2, -.62]]), M.red, true);
    // 쿠션 밑 그늘
    const sg = sweep(v, [[-.34, .004], [0, .004]]), al = []; for (let i = 0; i < sg.attributes.uv.count; i++) { const k = sg.attributes.uv.getY(i); al.push(0, 0, 0, k * .55); }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(al, 4)); const sm = add(sg, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide})); sm.receiveShadow = false; sm.renderOrder = 1;
    // 호족반 다리
    const prof = [[.10, 0], [.26, .02], [.28, .10], [.16, .22], [.10, .5], [.12, .95], [.22, 1.4], [.30, 1.75], [.30, 2.05], [0, 2.05]].map(p => new THREE.Vector2(...p)), lg = new THREE.LatheGeometry(prof, 20);
    const legs = table.round || v.length <= 6 ? [0, 1, 2, 3, 4, 5].map(i => { const a = (i + (table.round ? .5 : 0)) / 6 * Math.PI * 2, r = (table.round || 370) * S - .1; return [Math.cos(a) * r, Math.sin(a) * r]; }) : [[-3.9, -1.8], [3.9, -1.8], [-3.9, 1.8], [3.9, 1.8]];
    for (const [x, z] of legs) { const o = add(lg, M.lacquer, true); o.position.set(x, -2.6, z); }
    this.setDevices(table);
  }
  setDevices(t) {
    if (this.dev) { this.g.remove(this.dev); }
    const d = this.dev = new THREE.Group(), M = this.m; this.g.add(d); this.pads = []; this.bumpers = []; this.walls = [];
    for (const w of t.walls) {
      const ax = w.ax * S, az = w.ay * S, bx = w.bx * S, bz = w.by * S, len = Math.hypot(bx - ax, bz - az), g = new THREE.Group(); g.position.set((ax + bx) / 2, 0, (az + bz) / 2); g.rotation.y = -Math.atan2(bz - az, bx - ax);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(.068, len, 6, 14), M.wood); body.rotation.z = Math.PI / 2; body.position.y = .24; g.add(body);
      const base = new THREE.Mesh(new THREE.BoxGeometry(len, .22, .12), M.wood); base.position.y = .11; g.add(base);
      const cols = ['#c8372a', '#2f8f78', '#e6b04a', '#2c5fa8'], n = Math.max(2, Math.round(len / .42));
      for (let i = 0; i <= n; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.079, .079, .055, 16), new THREE.MeshStandardMaterial({color: cols[i % 4], roughness: .4})); r.rotation.z = Math.PI / 2; r.position.set(-len / 2 + len * i / n, .24, 0); g.add(r); }
      for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(.088, 16, 12), M.brass); k.position.set(s * len / 2, .30, 0); g.add(k); const c = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .28, 14), M.lacquer); c.position.set(s * len / 2, .14, 0); g.add(c); }
      g.traverse(o => { o.castShadow = o.receiveShadow = true; }); g.scale.y = .01; d.add(g); this.walls.push(g);
    }
    for (const z of t.zones) { const o = new THREE.Mesh(new THREE.CircleGeometry(z.r * S, 48), M.zone[z.attr]); o.rotation.x = -Math.PI / 2; o.position.set(z.x * S, .006, z.y * S); o.receiveShadow = true; o.renderOrder = 2; d.add(o); this.pads.push(o); }
    for (const p of t.portals) {
      const c = PORTAL_COLORS[p.pair % 2], o = new THREE.Mesh(new THREE.CircleGeometry(p.r * S * 1.06, 48), new THREE.ShaderMaterial({uniforms: {t: this.time, a: {value: new THREE.Color(c[0])}, b: {value: new THREE.Color(c[1])}}, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: PORTAL_FRAG}));
      o.rotation.x = -Math.PI / 2; o.position.set(p.x * S, .01, p.y * S); o.renderOrder = 2; d.add(o);
      const r = new THREE.Mesh(new THREE.TorusGeometry(p.r * S * 1.08, .028, 10, 48), M.brass); r.rotation.x = Math.PI / 2; r.position.set(p.x * S, .02, p.y * S); r.castShadow = true; d.add(r);
    }
    for (const u of t.bumpers) {
      const g = new THREE.Group(), r = u.r * S; g.position.set(u.x * S, 0, u.y * S);
      const b = new THREE.Mesh(new THREE.LatheGeometry([[r * .86, 0], [r * .99, .10], [r, .20], [r * .97, .30], [r * .86, .36], [r * .80, .37]].map(p => new THREE.Vector2(...p)), 40), M.red); g.add(b);
      const top = new THREE.Mesh(new THREE.CircleGeometry(r * .84, 40), M.taegeuk); top.rotation.x = -Math.PI / 2; top.position.y = .372; g.add(top);
      for (const y of [.05, .33]) { const k = new THREE.Mesh(new THREE.TorusGeometry(r * (y < .1 ? .92 : .93), .02, 8, 40), M.brass); k.rotation.x = Math.PI / 2; k.position.y = y; g.add(k); }
      g.traverse(o => { o.castShadow = o.receiveShadow = true; }); d.add(g); this.bumpers.push(g);
    }
  }
  update(dt) {
    this.time.value += dt;
    for (const w of this.walls) w.scale.y += (1 - w.scale.y) * Math.min(1, dt * 7);
    for (const p of this.pads) p.rotation.z += dt * .15;
    for (const b of this.bumpers) { const k = b.userData.hit || 0; b.userData.hit = Math.max(0, k - dt * 4); b.scale.set(1 + k * .14, 1 - k * .22, 1 + k * .14); }
  }
  dispose() { this.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
}
