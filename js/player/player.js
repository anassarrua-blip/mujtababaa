import * as THREE from 'three';
import { clamp } from '../utils/noise.js';

// First-Person-Controller mit Pointer Lock, Gravitation, Sprint, Sprung und Kopf-Wippen.
export class Player {
  constructor(camera, world, canvas) {
    this.camera = camera;
    this.world = world;
    this.canvas = canvas;

    this.position = new THREE.Vector3(0, 0, 24);
    this.velocity = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = 0;

    this.eyeHeight = 1.7;
    this.crouchHeight = 1.1;
    this.walkSpeed = 6.2;
    this.sprintSpeed = 10.5;
    this.jumpSpeed = 7.6;
    this.gravity = 22;

    this.onGround = false;
    this.sprinting = false;
    this.moving = false;

    this.health = 100;
    this.maxHealth = 100;
    this.mana = 100;
    this.maxMana = 100;
    this.manaRegen = 9;       // pro Sekunde
    this.dead = false;

    this.bobPhase = 0;
    this.bobAmount = 0;
    this.landImpact = 0;

    this.keys = {};
    this.sensitivity = 1.0;
    this.locked = false;

    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();

    this._bindEvents();
    this.spawn();
  }

  spawn() {
    const a = this._findClearSpawnAngle();
    this.position.set(Math.cos(a) * 26, 0, Math.sin(a) * 26);
    this.position.y = this.world.terrainHeight(this.position.x, this.position.z) + this.eyeHeight;
    this.velocity.set(0, 0, 0);
    this.health = this.maxHealth;
    this.mana = this.maxMana;
    this.dead = false;
    this.yaw = a + Math.PI;  // Blick Richtung Dorfzentrum
    this.pitch = -0.05;
  }

  // Spawnwinkel suchen: Punkt frei UND freie Sichtlinie Richtung Dorfzentrum
  _findClearSpawnAngle() {
    const providers = this.world.decor.collisionProviders;
    const R = 26;
    const blocked = (x, z, pad) => providers.some((c) => {
      const dx = x - c.x, dz = z - c.z;
      return dx * dx + dz * dz < (c.radius + pad) ** 2;
    });
    const viewBlocked = (a) => {
      for (let d = 3; d <= 14; d += 1) {
        const x = Math.cos(a) * (R - d), z = Math.sin(a) * (R - d);
        if (blocked(x, z, 1.2)) return true;
      }
      return false;
    };
    for (let i = 0; i < 48; i++) {
      const a = Math.PI * 0.9 + i * 0.13;
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      if (!blocked(x, z, 1.6) && !viewBlocked(a)) return a;
    }
    return Math.PI * 0.9;
  }

  _bindEvents() {
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space') e.preventDefault();
      this.keys[e.code] = true;
    });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked || this.dead) return;
      const s = 0.0021 * this.sensitivity;
      this.yaw -= e.movementX * s;
      this.pitch -= e.movementY * s;
      this.pitch = clamp(this.pitch, -Math.PI / 2 + 0.05, Math.PI / 2 - 0.05);
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  requestLock() { this.canvas.requestPointerLock(); }
  releaseLock() { document.exitPointerLock(); }

  lookDir(out = new THREE.Vector3()) {
    this._euler.set(this.pitch, this.yaw, 0);
    return out.set(0, 0, -1).applyEuler(this._euler).normalize();
  }

  damage(amount) {
    if (this.dead) return;
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) {
      this.dead = true;
      if (this.onDeath) this.onDeath();
    }
    if (this.onDamaged) this.onDamaged(amount);
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  update(dt) {
    // Mana-Regeneration
    this.mana = Math.min(this.maxMana, this.mana + this.manaRegen * dt);

    const speed = this.sprinting ? this.sprintSpeed : this.walkSpeed;

    // Eingaberichtung
    let ix = 0, iz = 0;
    if (this.keys['KeyW']) iz -= 1;
    if (this.keys['KeyS']) iz += 1;
    if (this.keys['KeyA']) ix -= 1;
    if (this.keys['KeyD']) ix += 1;

    this.sprinting = !!this.keys['ShiftLeft'] && (ix !== 0 || iz !== 0);
    this.moving = ix !== 0 || iz !== 0;

    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    this._fwd.set(-sinY, 0, -cosY);
    this._right.set(cosY, 0, -sinY);

    const wish = new THREE.Vector3();
    wish.addScaledVector(this._fwd, -iz);
    wish.addScaledVector(this._right, ix);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);

    // Sanfte Beschleunigung (Boden) / weniger Kontrolle (Luft)
    const accel = this.onGround ? 14 : 3.5;
    this.velocity.x += (wish.x - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (wish.z - this.velocity.z) * Math.min(1, accel * dt);

    // Gravitation & Sprung
    this.velocity.y -= this.gravity * dt;
    if (this.keys['Space'] && this.onGround && !this.dead) {
      this.velocity.y = this.jumpSpeed;
      this.onGround = false;
      if (this.onJump) this.onJump();
    }

    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    // Kollisionen (Bäume, Häuser, Weltgrenze)
    this.world.resolveCollisions(this.position, 0.55);

    // Terrain
    const groundH = this.world.terrainHeight(this.position.x, this.position.z) + this.eyeHeight;
    if (this.position.y <= groundH) {
      if (!this.onGround && this.velocity.y < -8) {
        this.landImpact = Math.min(1, -this.velocity.y / 16);
        if (this.onLand) this.onLand(this.landImpact);
      }
      this.position.y = groundH;
      this.velocity.y = 0;
      this.onGround = true;
    } else if (this.position.y > groundH + 0.05) {
      this.onGround = false;
    }

    // Wasser: langsam + ertrinken nicht nötig, aber Tempo drosseln
    const terrainH = this.world.terrainHeight(this.position.x, this.position.z);
    this.inWater = terrainH < 0.2 && this.position.y - this.eyeHeight < 0.6;
    if (this.inWater) {
      this.position.y = Math.max(this.position.y, 0.2 + this.eyeHeight * 0.55);
      this.velocity.x *= 0.9; this.velocity.z *= 0.9;
    }

    // Kamera mit Kopf-Wippen
    const horizSpeed = Math.sqrt(this.velocity.x ** 2 + this.velocity.z ** 2);
    const targetBob = this.onGround ? Math.min(1, horizSpeed / this.walkSpeed) : 0;
    this.bobAmount += (targetBob - this.bobAmount) * Math.min(1, 8 * dt);
    this.bobPhase += dt * (this.sprinting ? 13 : 9);

    const bobY = Math.sin(this.bobPhase * 2) * 0.05 * this.bobAmount;
    const bobX = Math.cos(this.bobPhase) * 0.035 * this.bobAmount;
    this.landImpact = Math.max(0, this.landImpact - dt * 3);

    this._euler.set(this.pitch, this.yaw, 0);
    this.camera.position.set(
      this.position.x + bobX,
      this.position.y + bobY - this.landImpact * 0.3,
      this.position.z
    );
    this.camera.quaternion.setFromEuler(this._euler);
    this.camera.rotateZ(bobX * 0.35);
  }
}
