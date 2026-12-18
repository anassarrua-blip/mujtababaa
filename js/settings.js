// Grafik- und Spieleinstellungen mit localStorage-Persistenz.

const STORAGE_KEY = 'aetherfall-settings-v1';

export const QUALITY_PRESETS = {
  low:    { pixelRatio: 0.66, shadows: false, shadowMapSize: 512,  shadowDistance: 40,  particles: 0.4, antialias: false },
  medium: { pixelRatio: 0.85, shadows: true,  shadowMapSize: 1024, shadowDistance: 60,  particles: 0.7, antialias: false },
  high:   { pixelRatio: 1.0,  shadows: true,  shadowMapSize: 2048, shadowDistance: 80,  particles: 1.0, antialias: true },
  ultra:  { pixelRatio: 1.35, shadows: true,  shadowMapSize: 4096, shadowDistance: 110, particles: 1.5, antialias: true },
};

const DEFAULTS = {
  quality: 'high',
  viewDistance: 400,
  fov: 75,
  sensitivity: 1.0,
  volume: 0.8,
};

export class Settings {
  constructor() {
    this.data = { ...DEFAULTS };
    this.listeners = [];
    this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) this.data = { ...DEFAULTS, ...JSON.parse(raw) };
    } catch (e) { /* localStorage nicht verfügbar */ }
  }

  save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data)); } catch (e) { /* ignorieren */ }
  }

  get(key) { return this.data[key]; }

  set(key, value) {
    this.data[key] = value;
    this.save();
    for (const fn of this.listeners) fn(key, value);
  }

  preset() { return QUALITY_PRESETS[this.data.quality] || QUALITY_PRESETS.high; }

  onChange(fn) { this.listeners.push(fn); }
}
