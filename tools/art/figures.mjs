// Prompts für die Miniatur-Vorlagen (GPT Image 2.6 mit dem Kartenbild als Referenz), danach Meshy 7.
import fs from 'node:fs';
import { UNITS, TOKENS } from '../../src/engine/data.js';

const PALETTE = {
  orden: 'ash-grey and bone-white plate armor, burnished gold trim, ember-orange glowing runes',
  schmiede: 'blackened bronze, teal patina, glowing cyan lenses and seams',
  brut: 'glossy purple-black chitin, bone ridges, glowing magenta and acid-yellow glands',
  verderbte: 'tattered black and violet robes, cracked porcelain masks, sickly green witchfire',
  neutral: 'rust-brown leather, scavenged steel, battered gas mask, brass details',
};
const OBJECT = new Set(['panzerplatte', 'schildgenerator', 'rotorkanone']);
const CREATURE = (u) => u.tribe === 'brut' || ['leerenschlund', 'hungernde', 'fleischkoloss', 'blutaltar'].includes(u.id);

export function figurePrompt(u) {
  const kind = OBJECT.has(u.id) ? 'device' : CREATURE(u) ? 'creature' : u.tribe === 'schmiede' ? 'machine or cyborg' : 'character';
  const subject = OBJECT.has(u.id) ? `${u.art.replace(', mechanical object', '')}, built as a compact walker on short mechanical legs` : u.art;
  return `Turn the ${kind} from the reference image into one collectible tabletop wargame miniature figure: ${subject}. The complete full body from top to bottom, standing on the ground in a compact dynamic pose, painted miniature with the same colors as the reference (${PALETTE[u.tribe]}), crisp sculpted detail. No base, no plinth. Front three-quarter view, whole figure visible with margin around it, centered, single isolated object on a plain light grey studio background, soft even lighting, no cast shadow, no text.`;
}

if (process.argv[2] === 'json') {
  const keys = JSON.parse(fs.readFileSync('tools/art/jobs.json', 'utf8')).keys;
  const ids = JSON.parse(fs.readFileSync('tools/art/job-ids.json', 'utf8'));
  const done = new Set(['schildknappe', 'aasbestie', 'panzerplatte']);
  const reqs = [];
  for (const u of [...UNITS, ...TOKENS]) {
    if (done.has(u.id)) continue;
    const idx = keys.indexOf(`unit/${u.id}`);
    reqs.push({ index: idx, id: u.id, params: { model: 'gpt_image_2_6', quality: 'high', resolution: '1k', aspect_ratio: '1:1', count: 1, background: 'transparent', medias: [{ role: 'image_references', value: ids[idx] }], prompt: figurePrompt(u) } });
  }
  console.log(JSON.stringify(reqs));
}
