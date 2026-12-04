// Spieldaten: Völker, Diener, Helden. Reine Daten, keine Logik.
// Texte: [n] wird beim goldenen Diener verdoppelt.

export const TRIBES = {
  orden: { name: 'Orden', color: '#e39a4c', blurb: 'Aschenritter mit Schutzfeldern und Weihen' },
  schmiede: { name: 'Schmiede', color: '#4fc7c2', blurb: 'Kybernetische Maschinen, Drohnen und Einbau-Module' },
  brut: { name: 'Brut', color: '#c157d9', blurb: 'Fremder Schwarm, der sich vermehrt und wächst' },
  verderbte: { name: 'Verderbte', color: '#86d34a', blurb: 'Leerenkult, der verschlingt und Blut opfert' },
  neutral: { name: 'Söldner', color: '#c9b48a', blurb: 'Unterstadt-Söldner ohne Banner' },
};

export const KEYWORDS = {
  taunt: { name: 'Bollwerk', text: 'Gegner müssen zuerst Diener mit Bollwerk angreifen.' },
  shield: { name: 'Schutzfeld', text: 'Der erste Schaden, den dieser Diener erleidet, wird ignoriert.' },
  venom: { name: 'Toxin', text: 'Vernichtet jeden Diener, dem er Schaden zufügt.' },
  windfury: { name: 'Doppelschlag', text: 'Greift zweimal hintereinander an.' },
  reborn: { name: 'Wiederkehr', text: 'Kehrt nach dem ersten Tod mit 1 Leben zurück.' },
  magnetic: { name: 'Einbau', text: 'Kann links neben einem Schmiede-Diener in ihn eingebaut werden und gibt ihm seine Werte und Fähigkeiten.' },
  battlecry: { name: 'Kampfruf', text: 'Wirkt, wenn du den Diener aus der Hand ausspielst.' },
  deathrattle: { name: 'Vermächtnis', text: 'Wirkt, wenn der Diener stirbt.' },
  soc: { name: 'Gefechtsbeginn', text: 'Wirkt zu Beginn jedes Kampfes.' },
};

// Kunststil je Volk für die Bildgenerierung
export const TRIBE_ART = {
  orden: 'ash-grey and bone-white ornate plate armor with burnished gold filigree, glowing ember-orange runes, flickering candlelight, incense smoke',
  schmiede: 'blackened bronze and teal-patina cybernetic body, cables, pistons and exhaust pipes, glowing cyan optic lenses, hissing steam',
  brut: 'glossy purple-black alien chitin and bone plates, bioluminescent magenta and acid-yellow glands, wet organic insectoid horror',
  verderbte: 'tattered black ritual robes, bruised violet and sickly green witchfire, warped flesh, occult porcelain masks',
  neutral: 'rust-brown leather and scavenged steel, battered gas mask, sodium-yellow industrial floodlights, underhive mercenary',
};

// Diener. kw: Schlüsselwörter. tags: Effektmarker für die Oberfläche.
export const UNITS = [
  // ---------- Stufe 1 ----------
  { id: 'schildknappe', name: 'Schildknappe', tribe: 'orden', tier: 1, atk: 1, hp: 1, kw: ['taunt', 'shield'],
    text: 'Bollwerk. Schutzfeld.', ai: 3,
    art: 'a young squire in heavy ash-grey armor holding a tall tower shield engraved with a flame, determined face' },
  { id: 'weihrauchtraeger', name: 'Weihrauchträger', tribe: 'orden', tier: 1, atk: 1, hp: 2, tags: ['battlecry'],
    text: 'Kampfruf: Gib einem anderen befreundeten Diener +[1]/+[1].', target: 'friendly', ai: 3,
    art: 'a hooded acolyte swinging a smoking brass censer on a chain, glowing embers, bone-white robes over armor' },
  { id: 'wartungsdrohne', name: 'Wartungsdrohne', tribe: 'schmiede', tier: 1, atk: 1, hp: 2, tags: ['deathrattle'],
    text: 'Vermächtnis: Beschwöre eine 1/1 Splitterdrohne.', ai: 3,
    art: 'a small floating maintenance drone with welding arms and a single cyan eye, rivets and soot, hovering' },
  { id: 'schwarmspaeher', name: 'Schwarmspäher', tribe: 'brut', tier: 1, atk: 1, hp: 1, tags: ['battlecry'],
    text: 'Kampfruf: Beschwöre eine 1/1 Larve.', ai: 3,
    art: 'a lean alien scout creature with long antennae and many eyes, crouching, chitin spines' },
  { id: 'blutpilger', name: 'Blutpilger', tribe: 'verderbte', tier: 1, atk: 3, hp: 2, tags: ['battlecry'],
    text: 'Kampfruf: Dein Held erleidet 2 Schaden.', ai: 2,
    art: 'a gaunt pilgrim cultist with a cracked white mask, self-inflicted wounds glowing green, ritual dagger' },
  { id: 'schrotthaendler', name: 'Schrotthändler', tribe: 'neutral', tier: 1, atk: 1, hp: 2,
    text: 'Wenn du diesen Diener verkaufst, erhältst du [1] zusätzliches Gold.', ai: 2,
    art: 'a scrap dealer with goggles and a huge backpack full of salvaged machine parts, grinning' },

  // ---------- Stufe 2 ----------
  { id: 'kaplan', name: 'Kaplan der Glut', tribe: 'orden', tier: 2, atk: 2, hp: 3, tags: ['battlecry'],
    text: 'Kampfruf: Gib einem anderen befreundeten Orden-Diener Schutzfeld.', target: 'friendly-orden', ai: 4,
    art: 'a stern battle chaplain with a burning halo, holding a relic lantern and a mace, scarred face' },
  { id: 'fahnentraeger', name: 'Fahnenträger', tribe: 'orden', tier: 2, atk: 1, hp: 4, tags: ['trigger'],
    text: 'Am Ende deines Zuges: Gib den benachbarten Dienern +[1]/+[1].', ai: 5,
    art: 'an armored standard bearer holding a tall tattered war banner with a flame sigil, smoke behind' },
  { id: 'panzerplatte', name: 'Panzerplatte', tribe: 'schmiede', tier: 2, atk: 1, hp: 3, kw: ['taunt', 'magnetic'],
    text: 'Einbau. Bollwerk.', ai: 4,
    art: 'a heavy armored shield module with hydraulic clamps and magnetic coupling, glowing cyan seams, mechanical object' },
  { id: 'oelpriester', name: 'Ölpriester', tribe: 'schmiede', tier: 2, atk: 3, hp: 2, tags: ['deathrattle'],
    text: 'Vermächtnis: Gib [1] zufälligen befreundeten Schmiede-Diener Schutzfeld.', ai: 4,
    art: 'a cyborg priest with an oil-dripping mechanical censer, hooded, many cables from the back of the skull' },
  { id: 'nestwaechterin', name: 'Nestwächterin', tribe: 'brut', tier: 2, atk: 2, hp: 2, tags: ['trigger'],
    text: 'Immer wenn du einen anderen Brut-Diener beschwörst, erhält er +[1] Angriff.', ai: 5,
    art: 'a hunched alien guardian creature curled protectively around glowing eggs, bioluminescent sacs' },
  { id: 'saeurespeier', name: 'Säurespeier', tribe: 'brut', tier: 2, atk: 2, hp: 2, tags: ['deathrattle'],
    text: 'Vermächtnis: Beschwöre zwei 1/1 Larven.', ai: 5,
    art: 'an alien beast spitting a stream of glowing acid, bloated throat sac, dripping mandibles' },
  { id: 'seuchenkultist', name: 'Seuchenkultist', tribe: 'verderbte', tier: 2, atk: 2, hp: 2, tags: ['battlecry'],
    text: 'Kampfruf: Gib einem anderen befreundeten Verderbten +[2]/+[2]. Dein Held erleidet 2 Schaden.', target: 'friendly-verderbte', ai: 4,
    art: 'a plague cultist in a bird-like porcelain mask pouring green ichor from a cracked chalice' },
  { id: 'kriegsprediger', name: 'Kriegsprediger', tribe: 'neutral', tier: 2, atk: 2, hp: 3, tags: ['trigger'],
    text: 'Am Ende deines Zuges: Gib einem anderen zufälligen befreundeten Diener +[1]/+[1].', ai: 4,
    art: 'a fiery street preacher with a loudspeaker horn strapped to his back, raising a fist, rust and sparks' },

  // ---------- Stufe 3 ----------
  { id: 'schwertheiliger', name: 'Schwertheiliger', tribe: 'orden', tier: 3, atk: 3, hp: 4, tags: ['trigger'],
    text: 'Immer wenn ein befreundeter Diener sein Schutzfeld verliert, erhält dieser Diener +[2]/+[2].', ai: 6,
    art: 'a towering warrior saint holding a huge flaming two-handed sword upright, halo of fire, cracked armor' },
  { id: 'busspredigerin', name: 'Bußpredigerin', tribe: 'orden', tier: 3, atk: 2, hp: 4, tags: ['battlecry'],
    text: 'Kampfruf: Gib deinen anderen Orden-Dienern +[1]/+[1].', ai: 5,
    art: 'a female penitent preacher with a chain-wrapped tome and glowing scripture scrolls, intense gaze, hood' },
  { id: 'schildgenerator', name: 'Schildgenerator', tribe: 'schmiede', tier: 3, atk: 2, hp: 2, kw: ['shield', 'magnetic'],
    text: 'Einbau. Schutzfeld.', ai: 5,
    art: 'a compact energy shield generator module projecting a shimmering golden hexagonal field, coils and capacitors, mechanical object' },
  { id: 'bergungslaeufer', name: 'Bergungsläufer', tribe: 'schmiede', tier: 3, atk: 3, hp: 3, tags: ['deathrattle'],
    text: 'Vermächtnis: Beschwöre zwei 1/1 Splitterdrohnen mit Schutzfeld.', ai: 6,
    art: 'a spider-legged salvage walker robot carrying drone pods on its back, crane arm, cyan lights' },
  { id: 'brutwuehler', name: 'Brutwühler', tribe: 'brut', tier: 3, atk: 3, hp: 3, tags: ['deathrattle'],
    text: 'Vermächtnis: Beschwöre zwei 2/2 Larven.', ai: 6,
    art: 'a burrowing alien worm-beast bursting from rubble, swollen body full of wriggling larvae' },
  { id: 'aasbestie', name: 'Aasbestie', tribe: 'brut', tier: 3, atk: 2, hp: 3, tags: ['trigger'],
    text: 'Immer wenn ein befreundeter Brut-Diener stirbt, erhält sie +[2]/+[1].', ai: 6,
    art: 'a scavenger alien hound with exposed ribs and too many teeth, feeding, glowing yellow eyes' },
  { id: 'leerenschlund', name: 'Leerenschlund', tribe: 'verderbte', tier: 3, atk: 2, hp: 2, tags: ['trigger'],
    text: 'Am Ende deines Zuges: Verschlinge [1] zufälligen Diener der Taverne und erhalte seine Werte.', ai: 7,
    art: 'a floating daemonic maw creature, a huge mouth of needle teeth in a void-black body, green flames' },
  { id: 'seuchentraeger', name: 'Seuchenträger', tribe: 'verderbte', tier: 3, atk: 2, hp: 3, kw: ['venom'],
    text: 'Toxin.', ai: 6,
    art: 'a bloated plague carrier with glass canisters of glowing green toxin fused into his body, gas mask' },
  { id: 'schmugglerin', name: 'Schmugglerin', tribe: 'neutral', tier: 3, atk: 2, hp: 2, tags: ['trigger'],
    text: 'Zu Beginn deines Zuges: Erhalte [1] Gold.', ai: 5,
    art: 'a sly smuggler woman with a long coat full of hidden pockets, holding a crate of contraband, hooded' },

  // ---------- Stufe 4 ----------
  { id: 'bannerherr', name: 'Bannerherr', tribe: 'orden', tier: 4, atk: 3, hp: 6, tags: ['trigger'],
    text: 'Am Ende deines Zuges: Gib deinen anderen Orden-Dienern +[1]/+[1].', ai: 9,
    art: 'a veteran knight lord with a banner pole fused to his backpack, gold laurel helmet, commanding pose' },
  { id: 'reliquienwaechter', name: 'Reliquienwächter', tribe: 'orden', tier: 4, atk: 3, hp: 6, kw: ['taunt', 'shield'],
    text: 'Bollwerk. Schutzfeld.', ai: 7,
    art: 'a massive armored guardian carrying a glowing reliquary casket chained to his chest, kneeling with shield' },
  { id: 'rotorkanone', name: 'Rotorkanone', tribe: 'schmiede', tier: 4, atk: 3, hp: 3, kw: ['windfury', 'magnetic'],
    text: 'Einbau. Doppelschlag.', ai: 7,
    art: 'a rotary autocannon weapon module with six spinning barrels and ammunition belts, muzzle glow, mechanical object' },
  { id: 'montagewerk', name: 'Montagewerk', tribe: 'schmiede', tier: 4, atk: 2, hp: 6, tags: ['trigger'],
    text: 'Nachdem ein anderer befreundeter Schmiede-Diener gestorben ist: Beschwöre eine [1]/[1] Splitterdrohne.', ai: 7,
    art: 'a walking fabrication machine with assembly arms building small drones in its chest, furnace glow' },
  { id: 'brutkokon', name: 'Brutkokon', tribe: 'brut', tier: 4, atk: 0, hp: 6, kw: ['taunt'], tags: ['deathrattle'],
    text: 'Bollwerk. Vermächtnis: Beschwöre zwei 3/3 Krallenbrut.', ai: 7,
    art: 'a pulsating alien cocoon of chitin and slime with silhouettes of clawed creatures inside, glowing veins' },
  { id: 'seelenernter', name: 'Seelenernter', tribe: 'verderbte', tier: 4, atk: 3, hp: 3, tags: ['battlecry'],
    text: 'Kampfruf: Verschlinge einen anderen befreundeten Diener und erhalte [1]-mal seine Werte.', target: 'friendly', ai: 6,
    art: 'a tall gaunt reaper cultist with a scythe made of bone, ghostly green souls swirling into its open chest' },
  { id: 'blutaltar', name: 'Blutaltar', tribe: 'verderbte', tier: 4, atk: 2, hp: 5, tags: ['trigger'],
    text: 'Am Ende deines Zuges: Dein Held erleidet 1 Schaden. Gib deinen anderen Verderbten +[1]/+[1].', ai: 8,
    art: 'a living altar creature made of fused flesh and stone with candles and a bleeding chalice, green fire' },
  { id: 'feldscher', name: 'Feldscher', tribe: 'neutral', tier: 4, atk: 3, hp: 4, tags: ['battlecry'],
    text: 'Kampfruf: Gib einem anderen befreundeten Diener Wiederkehr.', target: 'friendly', ai: 6,
    art: 'a grim battlefield medic with a mechanical injector arm and a satchel of glowing vials, blood-stained apron' },
  { id: 'kriegsherold', name: 'Kriegsherold', tribe: 'neutral', tier: 4, atk: 3, hp: 4, tags: ['soc'],
    text: 'Gefechtsbeginn: Gib deinen anderen Dienern +[1] Angriff.', ai: 7,
    art: 'a mercenary herald blowing a huge brass war horn, flags and smoke, battlefield floodlights' },

  // ---------- Stufe 5 ----------
  { id: 'kardinal', name: 'Kardinal der Glut', tribe: 'orden', tier: 5, atk: 4, hp: 6, tags: ['soc'],
    text: 'Gefechtsbeginn: Gib [2] zufälligen anderen befreundeten Dienern Schutzfeld.', ai: 10,
    art: 'an elderly cardinal in ornate armor and crimson-gold vestments, holding a burning staff, halo of flame' },
  { id: 'erzkonstrukteur', name: 'Erzkonstrukteur', tribe: 'schmiede', tier: 5, atk: 4, hp: 5, tags: ['deathrattle'],
    text: 'Vermächtnis: Beschwöre [2] zufällige Schmiede-Diener der Stufen 1 bis 3.', ai: 9,
    art: 'a master cyborg engineer with four mechanical arms holding tools and blueprints of holograms, hooded' },
  { id: 'schwarmhirn', name: 'Schwarmhirn', tribe: 'brut', tier: 5, atk: 4, hp: 6, tags: ['trigger'],
    text: 'Immer wenn du einen anderen Brut-Diener beschwörst, erhält er +[2]/+[2].', ai: 11,
    art: 'a giant pulsating alien brain creature with tendrils and psychic glow, many small eyes, floating' },
  { id: 'seuchenfuerst', name: 'Seuchenfürst', tribe: 'verderbte', tier: 5, atk: 4, hp: 5, kw: ['venom'], tags: ['soc'],
    text: 'Toxin. Gefechtsbeginn: Gib [1] zufälligen anderen befreundeten Diener Toxin.', ai: 9,
    art: 'a corpulent plague lord in rotting armor with a censer of green fumes, crown of rusted spikes' },
  { id: 'fleischkoloss', name: 'Fleischkoloss', tribe: 'verderbte', tier: 5, atk: 5, hp: 7, kw: ['taunt'], tags: ['trigger'],
    text: 'Bollwerk. Immer wenn dieser Diener Schaden erleidet und überlebt, erhält er +[2] Angriff.', ai: 9,
    art: 'a hulking stitched flesh colossus with chains and iron plates bolted into its body, roaring' },
  { id: 'echoprediger', name: 'Echoprediger', tribe: 'neutral', tier: 5, atk: 3, hp: 6, tags: ['aura'],
    text: 'Deine Kampfrufe werden 2-mal ausgelöst.', goldenText: 'Deine Kampfrufe werden 3-mal ausgelöst.', ai: 11,
    art: 'a blind preacher with speaker grilles instead of eyes, sound waves visibly rippling outward, long coat' },
  { id: 'gruftwaechter', name: 'Gruftwächter', tribe: 'neutral', tier: 5, atk: 2, hp: 7, tags: ['aura'],
    text: 'Deine Vermächtnisse werden 2-mal ausgelöst.', goldenText: 'Deine Vermächtnisse werden 3-mal ausgelöst.', ai: 11,
    art: 'a skeletal crypt warden with a lantern and ring of keys, tattered cloak, ghostly mist in a tomb' },

  // ---------- Stufe 6 ----------
  { id: 'heiliger', name: 'Lebender Heiliger', tribe: 'orden', tier: 6, atk: 5, hp: 9, kw: ['taunt', 'shield'], tags: ['soc'],
    text: 'Bollwerk. Schutzfeld. Gefechtsbeginn: Gib deinen anderen Orden-Dienern +[2]/+[2].', ai: 16,
    art: 'a radiant living saint in towering gilded armor with wings of fire and a blazing sword, awe-inspiring' },
  { id: 'kolosslaeufer', name: 'Kolossläufer', tribe: 'schmiede', tier: 6, atk: 7, hp: 7, tags: ['deathrattle'],
    text: 'Vermächtnis: Beschwöre drei 2/2 Splitterdrohnen mit Schutzfeld.', ai: 14,
    art: 'a colossal bipedal war machine with cathedral-like armor and smokestacks, drone bays opening' },
  { id: 'schwarmmutter', name: 'Schwarmmutter', tribe: 'brut', tier: 6, atk: 4, hp: 8, tags: ['soc'],
    text: 'Gefechtsbeginn: Fülle deine freien Plätze mit [2]/[2] Larven.', ai: 15,
    art: 'an enormous alien broodmother with an egg-laying abdomen, swarm of larvae crawling around her' },
  { id: 'hungernde', name: 'Der Hungernde', tribe: 'verderbte', tier: 6, atk: 4, hp: 4, tags: ['soc'],
    text: 'Gefechtsbeginn: Verschlinge die benachbarten Diener und erhalte [1]-mal ihre Werte.', ai: 14,
    art: 'a nightmarish void daemon that is mostly a gaping mouth with arms, swallowing light, green fire eyes' },
  { id: 'orbitalbatterie', name: 'Orbitalbatterie', tribe: 'neutral', tier: 6, atk: 2, hp: 5, tags: ['soc'],
    text: 'Gefechtsbeginn: Füge 3 zufälligen feindlichen Dienern [3] Schaden zu.', ai: 14,
    art: 'a mercenary artillery officer with a targeting visor, calling down glowing orbital strikes from the sky' },
  { id: 'herold', name: 'Herold des Endes', tribe: 'neutral', tier: 6, atk: 6, hp: 8, kw: ['windfury'],
    text: 'Doppelschlag.', ai: 13,
    art: 'a towering mercenary warlord in black spiked armor with twin chain-axes, burning city behind' },
];

// Spielmarken (nicht im Pool)
export const TOKENS = [
  { id: 'larve', name: 'Larve', tribe: 'brut', tier: 1, atk: 1, hp: 1, token: true, text: '', ai: 1,
    art: 'a small wriggling alien larva with tiny claws and glowing magenta spots' },
  { id: 'splitterdrohne', name: 'Splitterdrohne', tribe: 'schmiede', tier: 1, atk: 1, hp: 1, token: true, text: '', ai: 1,
    art: 'a tiny combat drone made of scrap shards with a single cyan eye and a small blade' },
  { id: 'krallenbrut', name: 'Krallenbrut', tribe: 'brut', tier: 1, atk: 3, hp: 3, token: true, text: '', ai: 3,
    art: 'a newly hatched clawed alien warrior creature, slime dripping, sharp scythe arms' },
];

export const SPELLS = [
  { id: 'kriegsbeute', name: 'Kriegsbeute', kind: 'spell',
    text: 'Entdecke einen Diener der Stufe [t].',
    art: 'a pile of war spoils on a dark altar: a glowing relic crate, gold coins, a sealed scroll, an ornate helmet' },
];

export const HEROES = [
  { id: 'severa', name: 'Kardinalin Severa', power: { name: 'Segnung', cost: 1, target: 'friendly',
    text: 'Gib einem befreundeten Diener +1/+2.' },
    art: 'a stern female cardinal-warrior with silver hair in ornate ash-grey armor and crimson vestments, burning halo' },
  { id: 'vell', name: 'Ferrarch Vell', power: { name: 'Überladung', passive: true,
    text: 'Passiv. Gefechtsbeginn: Dein linker Diener erhält Schutzfeld.' },
    art: 'an ancient cyborg overseer whose face is half bronze mask with three cyan optics, hood, mechanical tendrils' },
  { id: 'xalthea', name: 'Brutmutter Xal’thea', power: { name: 'Gelege', cost: 1,
    text: 'Beschwöre eine 1/1 Larve.' },
    art: 'an alien hive queen with an elegant elongated chitin crown and many eyes, regal and terrifying' },
  { id: 'morvane', name: 'Abt Morvane', power: { name: 'Blutzoll', cost: 0,
    text: 'Dein Held erleidet 2 Schaden. Erhalte 1 Gold.' },
    art: 'a veiled abbot of a void cult, face hidden behind black lace and a cracked porcelain mask, green candlelight' },
  { id: 'rusk', name: 'Quartiermeisterin Rusk', power: { name: 'Schwarzmarkt', cost: 0,
    text: 'Aktualisiere die Taverne.' },
    art: 'a tough one-eyed quartermaster woman with a cybernetic arm, ammunition bandoliers and a cigar, rusted armor' },
  { id: 'dravik', name: 'Kommandant Dravik', power: { name: 'Drill', passive: true,
    text: 'Passiv. Am Ende deines Zuges: Gib einem zufälligen befreundeten Diener +1/+1.' },
    art: 'a grizzled military commander with a scarred face, greatcoat with brass buttons, peaked cap, cigar' },
  { id: 'ignar', name: 'Sankt Ignar', power: { name: 'Letzte Weihe', passive: true,
    text: 'Passiv. Gefechtsbeginn: Dein rechter Diener erhält Wiederkehr.' },
    art: 'a broken martyr saint knight with cracked armor leaking golden light, bandaged eyes, serene expression' },
  { id: 'nyx', name: 'Archivarin Nyx', power: { name: 'Archiv', cost: 3,
    text: 'Entdecke einen Diener deiner Tavernenstufe.' },
    art: 'a pale archivist woman with augmented data-lenses over her eyes, surrounded by floating scrolls and cables' },
  { id: 'vargus', name: 'Kriegsherr Vargus', power: { name: 'Plünderung', passive: true,
    text: 'Passiv. Nach einem gewonnenen Kampf erhältst du im nächsten Zug 1 Gold mehr.' },
    art: 'a brutal mercenary warlord with an iron jaw prosthesis, trophy chains and a fur mantle over power armor' },
  { id: 'calder', name: 'Oberst Calder', power: { name: 'Artillerie', passive: true,
    text: 'Passiv. Gefechtsbeginn: Füge einem zufälligen feindlichen Diener Schaden in Höhe deiner Tavernenstufe +1 zu.' },
    art: 'a calm artillery colonel with a monocle-rangefinder implant, long coat, binoculars, distant explosions' },
];

export const KEEPER_ART = 'a hooded merchant of war standing behind a counter full of weapons and relics, half-cybernetic face with one glowing amber eye, sly smile';

export const UNIT_BY_ID = Object.fromEntries([...UNITS, ...TOKENS].map((u) => [u.id, u]));
export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));

// Pool-Größe je Stufe (Kopien pro Diener in der gemeinsamen Taverne)
export const POOL_COPIES = [0, 16, 15, 13, 11, 9, 7];
// Shop-Größe je Stufe
export const SHOP_SIZE = [0, 3, 4, 4, 5, 5, 6];
// Grundkosten, um von Stufe t auf t+1 zu kommen
export const UPGRADE_BASE = [0, 5, 7, 8, 9, 10, 0];
export const MAX_BOARD = 8;
export const MAX_HAND = 10;
export const START_HP = 30;
export const BUY_COST = 3;
