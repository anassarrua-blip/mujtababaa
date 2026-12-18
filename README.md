# Aetherfall — Ein stilisiertes Fantasy-Abenteuer

Ein 3D-First-Person-Fantasy-Spiel, das direkt im Browser läuft. Erkunde eine prozedural
generierte, stilisierte Welt mit Bergen, Seen, Wäldern und einem mittelalterlichen Dorf,
bekämpfe Kultisten mit einem Combo-basierten Magiesystem und erlebe Tag-Nacht-Zyklus
und dynamisches Wetter — alles in einer Handvoll Megabyte, ohne Installation.

**Technologie:** Three.js (WebGL), reines JavaScript/ES-Module, prozedurale Grafik & Sound
(keine externen Assets), kein Build-Schritt nötig.

## Spielen

**[▶ Spiel starten (GitHub Pages)](https://anassarrua-blip.github.io/mujtababaa/)**

Lokal starten (optional):

```bash
# irgendein statischer Server, z. B.:
python3 -m http.server 8080
# dann http://localhost:8080 öffnen
```

## Steuerung

| Taste | Aktion |
|---|---|
| `W` `A` `S` `D` | Bewegen |
| `Shift` | Sprinten |
| `Leertaste` | Springen |
| `Maus` | Umsehen |
| `Linksklick` | Ausgewählten Zauber wirken |
| `Rechtsklick` | Zweitzauber — Combos! |
| `1`–`4` / `Mausrad` | Zauber wählen |
| `Esc` | Pause / Maus freigeben |

### Combo-System

Wirke zwei verschiedene Zauber kurz hintereinander für mächtige Combo-Effekte:

- 🔥 Feuerball + ❄ Frostsplitter = **Dampfdruckwelle** (AoE-Schaden)
- ❄ + 🔥 = **Zersplittern** (Extraschaden an gefrorenen Gegnern)
- ✷ Arkanschuss + 🔥 = **Plasma-Explosion**
- ✚ Heilung + beliebiger Zauber = **Verstärkter Zauber**

## Grafikeinstellungen

Im Hauptmenü und im Pausenmenü: Qualitätsstufen (Niedrig → Ultra) steuern
Auflösungsskalierung, Schattenqualität/-distanz und Partikeldichte. Zusätzlich
einstellbar: Sichtweite, FOV, Mausempfindlichkeit, Lautstärke.

## Projektstruktur

```
index.html            Einstiegspunkt, Menü-/HUD-Markup
css/style.css         UI-Styling
js/main.js            Bootstrap & Game-Loop
js/settings.js        Einstellungen + Qualitäts-Presets
js/utils/noise.js     Value-Noise/fBm, RNG
js/world/terrain.js   Prozedurales Terrain & Wasser
js/world/sky.js       Himmel-Shader, Tag-Nacht-Zyklus, Beleuchtung
js/world/decor.js     Vegetation, Felsen, Dorf, Wolken
js/world/world.js     Welt-Orchestrierung, Kollisionen
js/player/player.js   First-Person-Controller
js/spells/            Magiesystem (Projektile, Combos)
js/enemies/           Gegner-KI
js/audio/audio.js     Prozeduraler Sound (WebAudio)
js/ui/                HUD & Menüs
```

## Entwicklung

Siehe [PROGRESS.md](PROGRESS.md) für den aktuellen Stand, bekannte Fehler und
nächste Schritte. Jede abgeschlossene Etappe wird als eigener Commit gesichert.
