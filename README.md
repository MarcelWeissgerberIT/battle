# Iron Requiem · Kriegsbanden-Arena

Ein Auto-Battler für Tablets im Browser: acht Kriegsherren, eine gemeinsame Taverne, automatische Kämpfe.
Düsteres Sci-Fi mit gotischen Kathedralen-Schmieden, Neon und Messing. Spielmechanik im Stil des
Auto-Battler-Genres, Welt, Namen, Karten und Bilder sind eigene.

**Spielen:** https://marcelweissgerberit.github.io/battle/

## So läuft eine Partie

- Du wählst einen von drei Helden, sieben KI-Gegner treten mit an. Jeder startet mit 30 Leben.
- **Taverne:** Oben stehen die Diener des Quartiermeisters auf acht Sechseck-Plätzen. Ziehen nach unten kauft (3 Gold),
  ziehen aus der Hand auf die eigene Reihe spielt aus, ziehen nach oben verkauft (1 Gold). Antippen zeigt Details.
- **Gold:** 3 in Runde 1, danach +1 pro Runde bis 10. *Neu* zieht ein frisches Angebot (1 Gold), *Stase* friert es ein.
- **Stufen:** Die Medaille hebt die Tavernenstufe (I–VI). Der Preis sinkt jede Runde um 1.
- **Dreier:** Drei gleiche Diener werden golden (doppelte Werte und Wirkung) und bringen Kriegsbeute.
- **Kampf:** automatisch, von links nach rechts, Bollwerk zuerst. Der Sieger macht Schaden in Höhe seiner Stufe plus der
  Stufen seiner überlebenden Diener.
- Vier Völker (Orden, Schmiede, Brut, Verderbte) plus Söldner, 45 Diener in sechs Stufen, zehn Helden.

Für das Tablet: Querformat, am besten über *Zum Home-Bildschirm* als Vollbild-App. Die Bühne ist 1600 × 1000 und
skaliert auf jede Größe. Der Spielstand wird im Browser gespeichert (*Fortsetzen* im Hauptmenü).

## Entwickeln

```bash
npm install
npm run dev      # http://localhost:5590
npm test         # Engine-Tests: 40 KI-Partien, 300 Zufallskämpfe
npm run build    # statische Seite in dist/
```

Jeder Push auf `main` baut die Seite und veröffentlicht sie über GitHub Pages (`.github/workflows/pages.yml`).

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/engine/` | Spielregeln ohne Oberfläche: Daten, Effekte, Taverne, Kampf, KI |
| `src/ui/` | Bühne, Diener-Darstellung, Kampfwiedergabe, Partikel, Sound |
| `public/assets/` | fertige Bilder, Musik, Intro-Video, Blender-Renderings |
| `tools/art/` | Prompts und Skripte für die Higgsfield-Bilder |
| `tools/blender/` | Blender-Skripte für Spieltisch, Rahmen, Knöpfe, Logo |

## Wie die Grafik entstanden ist

- **Higgsfield:** 62 Illustrationen mit GPT Image 2.6 (Diener, Helden, Quartiermeister, Titelbild, Tisch-Textur),
  das 10-Sekunden-Intro mit Seedance 2.5 aus dem Titelbild, drei Musikstücke mit ElevenLabs Music.
  Prompts: `tools/art/prompts.mjs`.
- **Blender 4.4 (Cycles):** Spieltisch mit 2 × 8 Sechseck-Sockeln und Neonleisten (Taverne und Kampf),
  Diener- und Heldenrahmen, Wertsteine, Münze, Knöpfe, Kartenrahmen und das 3D-Logo.

```bash
Blender -b --factory-startup -P tools/blender/board.py -- assets-src/render assets-src/art/misc__table.png
Blender -b --factory-startup -P tools/blender/ui_assets.py -- public/assets/ui
```

Die Original-PNGs aus Higgsfield liegen nicht im Repo (`assets-src/`), `tools/art/process.sh` macht daraus die Web-Dateien.
Soundeffekte werden im Browser mit WebAudio erzeugt.
