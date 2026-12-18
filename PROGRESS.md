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

## In Arbeit

- [ ] **Etappe 2 — Magisches Kampfsystem:** 4 Zauber (Feuerball, Frostsplitter, Arkanschuss,
  Heilung), Mana-Kosten, Cooldowns, Partikel-Projektile, Combo-System (Feuer+Frost etc.)

## Nächste Schritte

1. Etappe 2: Kampfsystem (`js/spells/`)
2. Etappe 3: Gegner-KI (Kultisten mit Kapuzen: Patrouille → Verfolgung → Angriff → Tod)
3. Etappe 4: Wetter (Regen-Partikel, Sturm-Fog, Blitz), Nacht-Gegner-Boost
4. Etappe 5: Visuelle Qualitätskontrolle per Screenshots (Playwright/headless),
   Performance-Tuning, Gizmo-Polish
5. Etappe 6: GitHub Pages final prüfen

## Bekannte Fehler

- (noch keine bekannt — Kampfsystem steht noch aus)

## Entscheidungen / Notizen

- Kein Build-System bewusst gewählt: GitHub Pages liefert ES-Module direkt aus;
  Three.js kommt per importmap vom jsDelivr-CDN (pinnte Version 0.170.0).
- Charaktere (Gegner) werden Kapuzen/Helme tragen statt Gesichtern (Anforderung).
- Tag-Länge: 8 Realminuten; Start um 08:30.
