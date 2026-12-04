// Macht aus dist/index.html eine Seite ohne html/head/body-Gerüst für das claude.ai-Artifact
// und legt die Figuren zusätzlich als Base64-Text ab (der Artifact-Dienst liefert keine .glb aus).
import fs from 'node:fs';
const html = fs.readFileSync('dist/index.html', 'utf8');
const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
const heads = [...html.matchAll(/<(script|link)\b[^>]*(?:src|href)="\.\/assets\/index-[^"]+"[^>]*>(?:<\/script>)?/g)].map((m) => m[0]);
const body = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[^>]*src="\.\/src\/main\.js"[^>]*><\/script>/, '');
const out = `${title}\n<script>window.__ARTIFACT = true;</script>\n${heads.join('\n')}\n${body.trim()}\n`;
fs.writeFileSync('dist/spiel.html', out);
for (const f of fs.readdirSync('dist/assets/fig')) {
  if (!f.endsWith('.glb')) continue;
  fs.writeFileSync(`dist/assets/fig/${f}.txt`, fs.readFileSync(`dist/assets/fig/${f}`).toString('base64'));
}
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = `${d}/${e.name}`;
    if (e.isDirectory()) walk(p);
    else if (!p.endsWith('.glb') && !p.endsWith('.wasm') && !p.endsWith('index.html') && !p.endsWith('spiel.html') && !p.endsWith('.webmanifest')) files.push(p.slice(5));
  }
};
walk('dist');
fs.writeFileSync('dist/artifact-files.json', JSON.stringify(files));
console.log(files.length, 'Dateien');
