// Baut die Bild-Prompts für Higgsfield (GPT Image 2.6) aus den Spieldaten.
import { UNITS, TOKENS, SPELLS, HEROES, TRIBE_ART, KEEPER_ART } from '../../src/engine/data.js';

const STYLE = 'Grimdark gothic science-fiction trading card game illustration, painterly digital oil painting, dramatic chiaroscuro rim lighting, drifting smoke, embers and dust, deep shadows, desaturated palette with a strong accent glow, dark smoky vignette background, highly detailed, epic and menacing, original design. No text, no letters, no logos, no emblems of existing franchises, no frame, no border, no watermark.';

export function unitPrompt(u) {
  const obj = /mechanical object|pile of/.test(u.art);
  const comp = obj
    ? 'The object is centered and fills the middle of the square image.'
    : 'Single figure, head and upper body centered, facing the viewer, filling the middle of the square image.';
  const tribe = u.tribe ? TRIBE_ART[u.tribe] : 'dark altar, candlelight, gold and iron';
  return `${u.art}. ${tribe}. ${comp} ${STYLE}`;
}
export function heroPrompt(h) {
  return `Heroic portrait of ${h.art}. Head and shoulders centered, three-quarter view, looking at the viewer, commanding presence. ${STYLE}`;
}

export function allJobs() {
  const jobs = [];
  for (const u of [...UNITS, ...TOKENS, ...SPELLS]) jobs.push({ key: `unit/${u.id}`, prompt: unitPrompt(u), aspect: '1:1' });
  for (const h of HEROES) jobs.push({ key: `hero/${h.id}`, prompt: heroPrompt(h), aspect: '1:1' });
  jobs.push({ key: 'misc/keeper', prompt: `Portrait of ${KEEPER_ART}. Head and upper body centered, facing the viewer. ${STYLE}`, aspect: '1:1' });
  jobs.push({ key: 'misc/title', prompt: `Wide establishing shot of a vast gothic cathedral-forge war hall: colossal pillars, burning orange stained-glass windows, molten metal channels, silhouettes of armored knights, cyborgs, alien creatures and robed cultists facing each other across a great iron war table, smoke, embers, god rays, the center top kept dark and empty. Cinematic, ${STYLE}`, aspect: '16:9', res: '2k' });
  jobs.push({ key: 'misc/table', prompt: 'Top-down orthographic flat texture of an ancient engraved dark iron war table surface: hammered blackened steel plates, brass inlay lines, rivets, scratches, soot, faint ember-orange glowing runic engravings in the seams, evenly lit, no perspective, no objects, seamless material texture, no text, no letters.', aspect: '1:1', res: '2k' });
  return jobs;
}

if (process.argv[2] === 'json') {
  const jobs = allJobs();
  const req = jobs.map((j, i) => ({ index: i, params: { model: 'gpt_image_2_6', prompt: j.prompt, aspect_ratio: j.aspect, quality: 'high', resolution: j.res || '1k', count: 1 } }));
  console.log(JSON.stringify({ keys: jobs.map((j) => j.key), requests: req }));
}
