import { clamp } from '../utils/noise.js';

// Verwaltet Hauptmenü, Pause, Einstellungen, Steuerungs-Hilfe und Todesbildschirm.
export class Menu {
  constructor(game, callbacks) {
    this.game = game;
    this.cb = callbacks;

    this.el = {
      mainMenu: document.getElementById('main-menu'),
      pause: document.getElementById('pause-menu'),
      settings: document.getElementById('settings-panel'),
      controls: document.getElementById('controls-panel'),
      death: document.getElementById('death-screen'),
      deathStats: document.getElementById('death-stats'),
    };

    this._settingsReturnTo = 'main';

    this._bindButtons();
    this._bindSettings();
  }

  hideAll() {
    for (const el of Object.values(this.el)) el.classList.add('hidden');
  }

  _bindButtons() {
    document.getElementById('btn-play').addEventListener('click', () => this.cb.onPlay());
    document.getElementById('btn-resume').addEventListener('click', () => this.cb.onResume());
    document.getElementById('btn-quit').addEventListener('click', () => this.cb.onQuit());
    document.getElementById('btn-respawn').addEventListener('click', () => this.cb.onRespawn());

    document.getElementById('btn-settings').addEventListener('click', () => this.showSettings('main'));
    document.getElementById('btn-pause-settings').addEventListener('click', () => this.showSettings('pause'));
    document.getElementById('btn-controls').addEventListener('click', () => this.showControls('main'));

    document.getElementById('btn-settings-back').addEventListener('click', () => {
      this.el.settings.classList.add('hidden');
      if (this._settingsReturnTo === 'main') this.el.mainMenu.classList.remove('hidden');
      else this.el.pause.classList.remove('hidden');
    });

    document.getElementById('btn-controls-back').addEventListener('click', () => {
      this.el.controls.classList.add('hidden');
      this.el.mainMenu.classList.remove('hidden');
    });
  }

  _bindSettings() {
    const settings = this.game.settings;
    const q = document.getElementById('set-quality');
    const dist = document.getElementById('set-distance');
    const fov = document.getElementById('set-fov');
    const sens = document.getElementById('set-sens');
    const vol = document.getElementById('set-vol');

    q.value = settings.get('quality');
    dist.value = settings.get('viewDistance');
    fov.value = settings.get('fov');
    sens.value = settings.get('sensitivity');
    vol.value = Math.round(settings.get('volume') * 100);

    const updateLabels = () => {
      document.getElementById('val-distance').textContent = dist.value;
      document.getElementById('val-fov').textContent = fov.value;
      document.getElementById('val-sens').textContent = Number(sens.value).toFixed(1);
      document.getElementById('val-vol').textContent = vol.value;
    };
    updateLabels();

    q.addEventListener('change', () => { settings.set('quality', q.value); this.game.audio.uiClick(); });
    dist.addEventListener('input', () => { updateLabels(); settings.set('viewDistance', Number(dist.value)); });
    fov.addEventListener('input', () => { updateLabels(); settings.set('fov', Number(fov.value)); });
    sens.addEventListener('input', () => { updateLabels(); settings.set('sensitivity', Number(sens.value)); });
    vol.addEventListener('input', () => {
      updateLabels();
      settings.set('volume', Number(vol.value) / 100);
      this.cb.onVolume(Number(vol.value) / 100);
    });

    // Klick-Sounds für alle Buttons
    document.querySelectorAll('.btn').forEach((b) => {
      b.addEventListener('click', () => this.game.audio.uiClick());
    });
  }

  showSettings(returnTo) {
    this._settingsReturnTo = returnTo;
    this.hideAll();
    this.el.settings.classList.remove('hidden');
  }

  showControls(returnTo = 'main') {
    this.hideAll();
    this.el.controls.classList.remove('hidden');
  }

  showPause() {
    this.hideAll();
    this.el.pause.classList.remove('hidden');
  }

  showDeath(stats) {
    this.hideAll();
    this.el.deathStats.textContent = stats;
    this.el.death.classList.remove('hidden');
  }
}
