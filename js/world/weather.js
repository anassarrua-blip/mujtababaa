import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../utils/noise.js';
import { softSprite } from '../utils/softSprite.js';

// Dynamisches Wetter: Klar → Regen → Sturm mit Blitz-Einschlägen.
// Regenpartikel folgen dem Spieler; Fog und Wind reagieren auf das Wetter.

const WEATHER_LABELS = { clear: '', rain: '🌧 Regen', storm: '⛈ Sturm' };

export class Weather {
  constructor(scene, sky, audio) {
    this.scene = scene;
    this.sky = sky;
    this.audio = audio;

    this.state = 'clear';
    this.stateTimer = 40 + Math.random() * 50;
    this.intensity = 0;          // 0..1 Übergangsfaktor des aktuellen Zustands
    this.targetIntensity = 0;

    this.rainCount = 2200;
    this.rainArea = 70;
    this.rainHeight = 40;

    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * this.rainArea;
      positions[i * 3 + 1] = Math.random() * this.rainHeight;
      positions[i * 3 + 2] = (Math.random() - 0.5) * this.rainArea;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMat = new THREE.PointsMaterial({
      color: '#9ab8d8', size: 0.13, map: softSprite(), transparent: true, opacity: 0,
      depthWrite: false, fog: true,
    });
    this.rain = new THREE.Points(geo, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);

    this.lightningTimer = 4 + Math.random() * 8;
    this.flash = 0;
    this.darkness = 0;

    this.label = '';
    this.particleScale = 1;
  }

  setParticleScale(s) {
    this.particleScale = s;
  }

  _pickNextState() {
    // Korrelation: Sturm folgt oft auf Regen
    const roll = Math.random();
    if (this.state === 'clear') this.state = roll < 0.45 ? 'rain' : 'clear';
    else if (this.state === 'rain') this.state = roll < 0.4 ? 'storm' : (roll < 0.75 ? 'clear' : 'rain');
    else this.state = roll < 0.55 ? 'rain' : 'clear';
    this.stateTimer = 45 + Math.random() * 70;
  }

  update(dt, cameraPos, elapsed) {
    this.stateTimer -= dt;
    if (this.stateTimer <= 0) this._pickNextState();

    // Intensität weich anfahren
    const target = this.state === 'clear' ? 0 : this.state === 'rain' ? 0.6 : 1.0;
    this.intensity = lerp(this.intensity, target, Math.min(1, dt * 0.5));

    const active = this.intensity > 0.02;
    this.rain.visible = active && this.particleScale > 0;
    this.label = active ? WEATHER_LABELS[this.state] : '';

    if (this.rain.visible) {
      const count = Math.floor(this.rainCount * Math.min(1, this.particleScale));
      const pos = this.rain.geometry.attributes.position;
      const fallSpeed = this.state === 'storm' ? 42 : 30;
      const windX = this.state === 'storm' ? 10 : 3;
      const camX = cameraPos.x, camY = cameraPos.y, camZ = cameraPos.z;

      for (let i = 0; i < count; i++) {
        let y = pos.array[i * 3 + 1] - fallSpeed * dt;
        pos.array[i * 3] += windX * dt;
        if (y < -6) {
          y = this.rainHeight * (0.7 + Math.random() * 0.3);
          pos.array[i * 3] = (Math.random() - 0.5) * this.rainArea;
          pos.array[i * 3 + 2] = (Math.random() - 0.5) * this.rainArea;
        }
        pos.array[i * 3 + 1] = y;
      }
      pos.needsUpdate = true;

      // Partikelbox um den Spieler zentrieren
      this.rain.position.set(camX, camY - 6, camZ);
      this.rainMat.opacity = this.intensity * 0.55;
    }

    // Fog bei Wetter verdichten
    const baseFar = this.viewDistance || 400;
    this.sky.fog.far = baseFar * (1 - this.intensity * 0.45);
    this.sky.fog.near = 60 * (1 - this.intensity * 0.6);

    // Himmel & Licht abdunkeln (weich, auch beim Übergang zu Klar)
    const darkTarget = this.state === 'storm' ? 1 : this.state === 'rain' ? 0.55 : 0;
    this.darkness = lerp(this.darkness, darkTarget, Math.min(1, dt * 0.5));
    this.sky.stormAmount = this.darkness;

    // Blitz im Sturm
    if (this.state === 'storm' && this.intensity > 0.5) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 3 + Math.random() * 9;
        this.flash = 1;
        this.audio.thunder();
      }
    }

    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 2.5);
    }

    // Wind-Lautstärke
    this.audio.setWindLevel(0.3 + this.intensity * 0.7);

    return this.label;
  }

  // Aufhellung durch Blitz — wird von Sky/hemi übernommen
  get flashAmount() { return this.flash * this.flash; }
}
