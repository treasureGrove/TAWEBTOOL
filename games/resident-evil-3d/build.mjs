// 把 src/main.js（含 three.js）、样式表与页面骨架打包成一个 IIFE，并内联成单文件 index.html。
// 用法：npm install && node build.mjs（加 --no-minify 输出未压缩版本）
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

let esbuild;
try {
  esbuild = require('esbuild');
} catch {
  console.error('缺少 esbuild，请先在本目录运行：npm install');
  process.exit(1);
}

const minify = !process.argv.includes('--no-minify');
const result = await esbuild.build({
  entryPoints: [path.join(here, 'src/main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify,
  write: false,
  legalComments: 'none',
  logLevel: 'warning',
  // 允许用 NODE_PATH 指向别处已装好的 node_modules（不强制在本目录安装）
  nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
});

let js = result.outputFiles[0].text;
// 内联脚本里不能出现字面量 </script，否则 HTML 解析器会提前截断
js = js.replace(/<\/script/gi, '<\\/script');
if (js.includes('<!--')) {
  console.warn('警告：打包结果里含有 "<!--"，内联脚本可能被 HTML 解析器误判');
}

const tpl = fs.readFileSync(path.join(here, 'src/template.html'), 'utf8');
const css = fs.readFileSync(path.join(here, 'src/style.css'), 'utf8');
if (!tpl.includes('/*__CSS__*/') || !tpl.includes('/*__JS__*/')) {
  console.error('src/template.html 里找不到 /*__CSS__*/ 或 /*__JS__*/ 占位符');
  process.exit(1);
}
const html = tpl.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js);
const out = path.join(here, 'index.html');
fs.writeFileSync(out, html);
console.log(`index.html  ${(html.length / 1024).toFixed(0)} KB  (js ${(js.length / 1024).toFixed(0)} KB, css ${(css.length / 1024).toFixed(0)} KB, minify=${minify})`);
