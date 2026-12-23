// Blender 원본(.cache/art)을 웹용으로 줄여 assets/ 에 둔다.  node tools/pack.mjs
import {NodeIO, PropertyType} from '@gltf-transform/core';
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions';
import {dedup, prune, weld, simplify, quantize, meshopt, reorder} from '@gltf-transform/functions';
import {MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder} from 'meshoptimizer';
import fs from 'node:fs';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder});
fs.mkdirSync('assets', {recursive: true});
const jobs = [['dokkaebi', .42, .003, true], ['set', .55, .0012], ['lantern', 1, 0, true]];
for (const [name, ratio, error, rig] of jobs) {
  const doc = await io.read(`.cache/art/${name}.glb`);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    if (p.getAttribute('COLOR_1')) p.setAttribute('COLOR_0', p.getAttribute('COLOR_1'));      // 구운 빛은 COLOR_1에 실려 온다
    for (const s of p.listSemantics()) if (/^TEXCOORD|^COLOR_[1-9]/.test(s)) p.setAttribute(s, null);
  }
  await doc.transform(weld(), dedup({propertyTypes: [PropertyType.ACCESSOR, PropertyType.MATERIAL]}), prune());
  if (ratio < 1) await doc.transform(simplify({simplifier: MeshoptSimplifier, ratio, error}));
  if (rig) {           // 관절이 있는 모델: 좌표 양자화는 노드 기준점을 옮기므로 격자에 맞춰 반올림만 한다
    const done = new Set();
    for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'); if (done.has(a)) continue; done.add(a); const v = a.getArray(); for (let i = 0; i < v.length; i++) v[i] = Math.round(v[i] * 2048) / 2048; a.setArray(v); }
    await doc.transform(reorder({encoder: MeshoptEncoder}), quantize({pattern: /^(NORMAL|COLOR_0)$/, quantizeNormal: 8, quantizeColor: 8}));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  } else await doc.transform(meshopt({encoder: MeshoptEncoder, level: 'medium'}));
  const bin = await io.writeBinary(doc); fs.writeFileSync(`assets/${name}.glb`, bin);
  let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() || 0) / 3;
  console.log(name, (bin.byteLength / 1024).toFixed(0) + 'KB', tris + ' tris');
}
