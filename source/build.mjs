// node build.mjs → dist/index.html（單一檔案，Three.js 已內嵌，離線可玩）
import {build} from 'esbuild'; import fs from 'node:fs';
const r = await build({entryPoints: ['src/main.js'], bundle: true, write: false, minify: true, format: 'iife', charset: 'utf8', legalComments: 'inline'});
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
fs.mkdirSync('dist', {recursive: true}); fs.writeFileSync('dist/index.html', fs.readFileSync('src/page.html', 'utf8').replace('/*BUNDLE*/', () => js)); console.log((js.length / 1024 | 0) + ' KB');
