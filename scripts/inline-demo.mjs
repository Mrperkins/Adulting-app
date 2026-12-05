// Packs the demo build (dist-demo/) into one self-contained HTML file: dist-demo/adulting-os-demo.html
import { readFileSync, writeFileSync } from 'node:fs';

const dir = 'dist-demo';
let html = readFileSync(`${dir}/index.html`, 'utf8');
const m = html.match(/<script type="module" crossorigin src="\.\/assets\/([^"]+)"><\/script>/);
if (!m) throw new Error('demo script not found; run with VITE_DEMO=1');
const js = readFileSync(`${dir}/assets/${m[1]}`, 'utf8').replaceAll('</script', '<\\/script');
html = html.replace(m[0], '')
  .replace(/<link rel="(manifest|icon|apple-touch-icon|modulepreload|stylesheet)"[^>]*>\s*/g, '')
  .replace('<title>ADULTING_OS</title>', '<title>ADULTING_OS — Demo copy</title>');
const reporter = `<script>window.addEventListener('error',function(e){var r=document.getElementById('root');if(r&&!r.children.length){r.innerHTML='<div style="padding:24px;font:14px -apple-system,sans-serif;color:#F3EFE7"><b>The demo could not start.</b><br><br>'+String((e.error&&(e.error.stack||e.error.message))||e.message).replace(/</g,'&lt;')+'</div>';}});</script>`;
html = html.replace('</body>', () => `${reporter}\n<script>${js}</script>\n</body>`);
writeFileSync(`${dir}/adulting-os-demo.html`, html);
console.log(`wrote ${dir}/adulting-os-demo.html (${Math.round(html.length / 1024)} KB)`);
