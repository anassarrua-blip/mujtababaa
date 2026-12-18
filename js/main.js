import * as THREE from 'three';
import { Settings } from './settings.js';
import { World } from './world/world.js';
import { Player } from './player/player.js';
import { HUD } from './ui/hud.js';
import { AudioSystem } from './audio/audio.js';
import { Menu } from './ui/menu.js';
import { SpellSystem } from './spells/spells.js';
import { Staff } from './player/staff.js';
import { EnemyManager } from './enemies/enemies.js';
import { Weather } from './world/weather.js';

const canvas = document.getElementById('game-canvas');

class Game {
  constructor() {
    window.game = this;   // QA/Debug-Zugriff (Screenshots, Konsolen-Tests)
    this.settings = new Settings();
    this.audio = new AudioSystem();
    this.hud = new HUD();
    this.state = 'loading';       // loading | menu | playing | paused | dead

    this._initRenderer();
    this._initScene();
    this._initMenu();
    this._applySettings();

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.score = 0;

    window.addEventListener('resize', () => this._onResize());
    this._onResize();
    this._finishLoading();
    this._loop();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.settings.preset().antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.settings.get('fov'),
      window.innerWidth / window.innerHeight,
      0.1, 1500
    );

    this.world = new World(this.scene, this.settings);

    this.scene.add(this.camera);   // damit Kinder der Kamera (Zauberstab) gerendert werden

    this.player = new Player(this.camera, this.world, canvas);
    this.player.onLockChange = (locked) => {
      if (!locked && this.state === 'playing') this.pause();
    };
    this.player.onDamaged = () => {
      this.hud.flashDamage();
      this.audio.playerHurt();
    };
    this.player.onLand = (impact) => {
      this.audio.footstep(false);
    };
    this.player.onJump = () => {};
    this.player.onDeath = () => {
      this.state = 'dead';
      this.player.releaseLock();
      this.menu.showDeath(`Besiegte Gegner: ${this.score}`);
      this.audio.enemyDie();
    };

    this._stepTimer = 0;

    this.spells = new SpellSystem(this.scene, this.player, this.world, this.audio, this.hud);
    this.spells.staff = new Staff(this.camera);
    const first = this.spells.current;
    this.spells.staff.setColor('#ff9350', '#ff6a20');
    this.hud.selectSpell(first);
    this.spells.onCombo = (name) => {
      this.hud.showCombo(name);
      this.audio.combo();
    };

    this.enemies = new EnemyManager(this.scene, this.world, this.player, this.camera, this.audio, this.hud);
    this.spells.enemyProvider = () => this.enemies.list;
    this.enemies.onEnemyKilled = () => {
      this.addScore(1);
      this.player.heal(5);
    };

    this.weather = new Weather(this.scene, this.world.sky, this.audio);
    this.weather.setParticleScale(this.settings.preset().particles);
    this.weather.viewDistance = this.settings.get('viewDistance');
    this.settings.onChange((key, value) => {
      if (key === 'quality') this.weather.setParticleScale(this.settings.preset().particles);
      if (key === 'viewDistance') this.weather.viewDistance = value;
    });
  }

  _initMenu() {
    this.menu = new Menu(this, {
      onPlay: () => this.startGame(),
      onResume: () => this.resume(),
      onQuit: () => this.quitToMenu(),
      onRespawn: () => this.respawn(),
      onVolume: (v) => this.audio.setVolume(v),
    });
    this.settings.onChange((key, value) => {
      if (key === 'volume') this.audio.setVolume(value);
      if (key === 'fov') { this.camera.fov = value; this.camera.updateProjectionMatrix(); }
      if (key === 'quality') {
        this.renderer.shadowMap.enabled = this.settings.preset().shadows;
        this.world.applyQuality(this.settings.preset());
        this._onResize();
      }
      if (key === 'viewDistance') this.world.applyQuality(this.settings.preset());
      if (key === 'sensitivity') this.player.sensitivity = value;
    });
    this.player.sensitivity = this.settings.get('sensitivity');
  }

  _applySettings() {
    this.camera.fov = this.settings.get('fov');
    this.audio.setVolume(this.settings.get('volume'));
  }

  _onResize() {
    const pr = Math.min(window.devicePixelRatio || 1, this.settings.preset().pixelRatio);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  _finishLoading() {
    document.getElementById('loading-bar').style.width = '100%';
    setTimeout(() => {
      document.getElementById('loading').classList.add('hidden');
      document.getElementById('main-menu').classList.remove('hidden');
      this.state = 'menu';
    }, 400);
  }

  startGame() {
    this.audio.init();
    this.audio.resume();
    this.menu.hideAll();
    this.hud.show();
    this.state = 'playing';
    this.player.requestLock();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.menu.showPause();
    this.player.releaseLock();
  }

  resume() {
    this.state = 'playing';
    this.menu.hideAll();
    this.audio.resume();
    this.player.requestLock();
  }

  quitToMenu() {
    this.state = 'menu';
    this.menu.hideAll();
    this.hud.hide();
    this.player.releaseLock();
  }

  respawn() {
    this.player.spawn();
    this.score = 0;
    this.hud.setScore(0);
    this.state = 'playing';
    this.menu.hideAll();
    this.player.requestLock();
  }

  addScore(n) {
    this.score += n;
    this.hud.setScore(this.score);
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    const active = this.state === 'playing';
    if (active) {
      this.player.update(dt);
      this.spells.update(dt);
      this.enemies.setNight(this.world.isNight());
      this.enemies.update(dt);
      this._footsteps(dt);
    }

    this.world.update(dt, this.elapsed, this.camera.position);

    const weatherLabel = this.weather.update(dt, this.camera.position, this.elapsed);

    // Blitz-Aufhellung
    const flash = this.weather.flashAmount;
    this.renderer.toneMappingExposure = 1.05 + flash * 1.4;
    this.world.sky.hemi.intensity += flash * 2.5;

    // HUD
    if (this.state !== 'loading') {
      this.hud.updateVitals(this.player.health, this.player.maxHealth, this.player.mana, this.player.maxMana);
      this.hud.updateClock(this.world.clockLabel(), this.world.isNight(), weatherLabel);
    }

    // Audio-Umgebung
    if (this.audio.ctx) {
      const dayF = this.world.dayFactor();
      this.audio.setWindLevel(0.4 + (1 - dayF) * 0.3);
    }

    this.renderer.render(this.scene, this.camera);
  }

  _footsteps(dt) {
    if (!this.player.onGround || !this.player.moving) return;
    this._stepTimer -= dt;
    const interval = this.player.sprinting ? 0.32 : 0.48;
    if (this._stepTimer <= 0) {
      this._stepTimer = interval;
      this.audio.footstep(this.player.sprinting);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game();
});
