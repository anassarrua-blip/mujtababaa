// HUD-Updates: Lebensbalken, Mana, Zauberleiste, Combo-Banner, Uhr, Treffer-Effekt.

export class HUD {
  constructor() {
    this.root = document.getElementById('hud');
    this.healthFill = document.getElementById('health-fill');
    this.healthText = document.getElementById('health-text');
    this.manaFill = document.getElementById('mana-fill');
    this.manaText = document.getElementById('mana-text');
    this.spellSlots = [...document.querySelectorAll('.spell-slot')];
    this.comboBanner = document.getElementById('combo-banner');
    this.vignette = document.getElementById('damage-vignette');
    this.clockTime = document.getElementById('clock-time');
    this.clockIcon = document.getElementById('clock-icon');
    this.clockWeather = document.getElementById('clock-weather');
    this.scoreValue = document.getElementById('score-value');
    this.hint = document.getElementById('hint');
    this.crosshair = document.getElementById('crosshair');

    this._comboTimer = null;
    this._hintTimer = null;
    this._hurtTimer = null;
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }

  updateVitals(health, maxHealth, mana, maxMana) {
    this.healthFill.style.width = `${(health / maxHealth) * 100}%`;
    this.healthText.textContent = Math.ceil(health);
    this.manaFill.style.width = `${(mana / maxMana) * 100}%`;
    this.manaText.textContent = Math.floor(mana);
  }

  selectSpell(index) {
    this.spellSlots.forEach((s, i) => s.classList.toggle('selected', i === index));
  }

  setCooldown(index, fraction) {
    const slot = this.spellSlots[index];
    if (!slot) return;
    slot.querySelector('.cd-overlay').style.transform = `scaleY(${fraction})`;
  }

  setCrosshairCombat(active) {
    this.crosshair.classList.toggle('combat', active);
  }

  showCombo(text) {
    this.comboBanner.textContent = text;
    this.comboBanner.classList.remove('hidden');
    // Animation neu starten
    this.comboBanner.style.animation = 'none';
    void this.comboBanner.offsetWidth;
    this.comboBanner.style.animation = '';
    clearTimeout(this._comboTimer);
    this._comboTimer = setTimeout(() => this.comboBanner.classList.add('hidden'), 1500);
  }

  flashDamage() {
    this.vignette.classList.add('hurt');
    clearTimeout(this._hurtTimer);
    this._hurtTimer = setTimeout(() => this.vignette.classList.remove('hurt'), 90);
  }

  updateClock(label, isNight, weatherLabel = '') {
    this.clockTime.textContent = label;
    this.clockIcon.textContent = isNight ? '☾' : '☀';
    this.clockWeather.textContent = weatherLabel;
  }

  setScore(score) {
    this.scoreValue.textContent = score;
  }

  showHint(text, duration = 3500) {
    this.hint.textContent = text;
    this.hint.classList.remove('hidden');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.hint.classList.add('hidden'), duration);
  }
}
