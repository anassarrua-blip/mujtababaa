# Projektfortschritt — Aetherfall

> Diese Datei ist die zentrale Quelle für den Projektstatus. Eine neue KI-Sitzung
> kann hier ablesen, was erledigt ist, was gerade läuft und was als Nächstes kommt.

## Setup für neue Sitzungen

- **Repository:** `anassarrua-blip/mujtababaa`, Branch `main` (Spiel läuft direkt auf GitHub Pages)
- **Architektur:** statisches Three.js-Projekt (ES-Module + importmap, CDN `three@0.170.0`),
  **kein Build-Schritt** — Dateien bearbeiten, committen, Pages aktualisiert automatisch.
- **Wichtig:** Höhenabfrage der Welt immer über `world.terrainHeight(x, z)` (geteilte
  Noise-Funktion, siehe `js/world/terrain.js`).
- Einstellungen laufen über `js/settings.js` (localStorage, Qualitäts-Presets in `QUALITY_PRESETS`).
- Sound ist komplett prozedural (WebAudio) in `js/audio/audio.js` — keine Asset-Dateien.

## Abgeschlossen

- [x] **Etappe 0 — Projektstruktur** (erster Commit)
  - index.html mit Hauptmenü, Pause, Einstellungen, Steuerungs-Hilfe, HUD, Todesbildschirm
  - Styling im Fantasy-Look (Gold/Purpur, Cinzel-ähnliche Typografie)
- [x] **Etappe 1 — Kern-Engine**
  - Renderer (ACES-Tonemapping, PCF-Soft-Shadows), Game-Loop mit Zustandsmaschine
    (menu/playing/paused/dead), Pointer-Lock-Handling
  - Prozedurales Terrain (fBm-Höhenfeld, Berge am Rand, Seen, Dorf-Kessel), Vertex-Farben,
    Low-Poly-Flatshading, animiertes Wasser
  - Himmel-Shader (Gradient, Sonne, Mond, funkelnde Sterne), Tag-Nacht-Zyklus
    (8 Min pro Tag), sonnenverfolgte Schattenkamera, an den Horizont gekoppeltes Fog
  - Vegetation & Deko per Instancing: 420 Bäume, 160 Felsen, 900 Grasbüschel,
    Dorf mit 7 Häusern, Brunnen, Laternen (nachts beleuchtet), driftende Wolken
  - Kreis-Kollider für Bäume/Häuser/Laternen + Weltgrenze
  - First-Person-Controller: Pointer Lock, Sprint, Sprung, Gravitation, Kopf-Wipfen,
    Lande-Impact, Wasser-Drosselung
  - Prozeduraler Sound: Wind, Ambient-Musik-Pads, Schritte, UI-Klicks
  - HUD: Leben/Mana, Zauberleiste, Uhr, Score, Treffer-Vignette, Hinweis-Banner
  - Einstellungen: Qualitäts-Presets, Sichtweite, FOV, Sensitivität, Lautstärke (persistiert)

- [x] **Etappe 2 — Magisches Kampfsystem** (`js/spells/spells.js`, `js/player/staff.js`)
  - 4 Zauber: Feuerball, Frostsplitter, Arkanschuss, Heilung; Mana-Kosten, Cooldowns
  - Partikel-Projektile mit Trail/Impact-Effekten, FPS-Zauberstab-Modell
  - Combo-System (2 verschiedene Zauber kurz hintereinander → verstärkte Effekte)
- [x] **Etappe 3 — Gegner-KI** (`js/enemies/enemies.js`)
  - Kapuzen-Kultisten: Zustände Patrouille → Verfolgung → Angriff → Tod
  - Schattenblitz-Magier (Fernkampf), HP-Balken, Spawner, Todes-Effekte
- [x] **Etappe 4 — Dynamisches Wetter** (`js/world/weather.js`)
  - Regen-/Sturm-Partikel, Blitz mit Donner, Fog-Reaktion, Wind-Audio

## In Arbeit

- [ ] **Etappe 5 — Visuelle Qualitätskontrolle:** Screenshots (headless Browser),
  Performance-Tuning, visuelles Polish
  - Wasserwellen werden im Vertex-Shader animiert; Himmel-Farben und Lichtvektoren
    werden wiederverwendet, um CPU- und GC-Overhead zu reduzieren.

## Nächste Schritte

1. Etappe 5: Screenshots aus mehreren Szenarien (Tag/Nacht, Wetter, Kampf) prüfen und
   gefundene Schwächen beheben
2. Performance-Check (Draw Calls, Instancing, Partikelbudget)
3. Etappe 6: GitHub Pages final prüfen

## Bekannte Fehler

- (noch keine bekannt — visuelle Qualitätskontrolle steht aus)

## Entscheidungen / Notizen

- Kein Build-System bewusst gewählt: GitHub Pages liefert ES-Module direkt aus;
  Three.js kommt per importmap vom jsDelivr-CDN (pinnte Version 0.170.0).
- Charaktere (Gegner) werden Kapuzen/Helme tragen statt Gesichtern (Anforderung).
- Tag-Länge: 8 Realminuten; Start um 08:30.
