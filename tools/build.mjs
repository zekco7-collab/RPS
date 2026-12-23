// 게임 묶기: src/ + assets/ → game/  (서버 없이 index.html을 열어도 돌아가도록 일반 스크립트와 내장 에셋으로 만든다)
import * as esbuild from 'esbuild';
import fs from 'node:fs';
const mime = {glb: 'model/gltf-binary', jpg: 'image/jpeg', webp: 'image/webp'}, art = {};
for (const f of fs.readdirSync('assets')) { const [n, e] = f.split('.'); if (mime[e]) art[n] = `data:${mime[e]};base64,${fs.readFileSync('assets/' + f).toString('base64')}`; }
fs.mkdirSync('game', {recursive: true});
fs.writeFileSync('game/art.js', '// 생성된 파일 — tools/build.mjs\nwindow.RPS_ART=' + JSON.stringify(art) + ';\n');
const base = {bundle: true, minify: !process.argv.includes('--dev'), target: ['es2020', 'chrome90', 'safari15'], logLevel: 'info', legalComments: 'none'};
await Promise.all([
  esbuild.build({...base, entryPoints: ['src/main.js'], outfile: 'game/game.js', format: 'iife', charset: 'utf8'}),
  esbuild.build({...base, entryPoints: ['src/ui/game.css'], outfile: 'game/game.css', loader: {'.woff2': 'dataurl', '.webp': 'dataurl'}}),
]);
for (const f of fs.readdirSync('game')) console.log(f, (fs.statSync('game/' + f).size / 1024).toFixed(0) + 'KB');
