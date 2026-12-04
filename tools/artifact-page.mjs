// Macht aus dist/index.html eine Seite ohne html/head/body-Gerüst für das claude.ai-Artifact.
import fs from 'node:fs';
const html = fs.readFileSync('dist/index.html', 'utf8');
const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
const heads = [...html.matchAll(/<(script|link)\b[^>]*(?:src|href)="\.\/assets\/index-[^"]+"[^>]*>(?:<\/script>)?/g)].map((m) => m[0]);
const body = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[^>]*src="\.\/src\/main\.js"[^>]*><\/script>/, '');
const out = `${title}\n${heads.join('\n')}\n${body.trim()}\n`;
fs.writeFileSync('dist/spiel.html', out);
console.log(out);
