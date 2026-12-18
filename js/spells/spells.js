import * as THREE from 'three';
import { clamp } from '../utils/noise.js';
import { softSprite } from '../utils/softSprite.js';

// Magisches Kampfsystem: 4 Zauber, Projektile mit Partikel-Spuren, Explosions-
// Effekte und ein Combo-System (zwei verschiedene Zauber kurz hintereinander).

export const SPELLS = [
  {
    id: 'fire', name: 'Feuerball', key: '1',
    color: '#ff9350', light: '#ff6a20', glyph: 'glyph-fire',
    cost: 18, cooldown: 0.85, speed: 40, damage: 30, aoe: 4.5, projectile: true,
  },
  {
    id: 'frost', name: 'Frostsplitter', key: '2',
    color: '#8fd8ff', light: '#50b0ff', glyph: 'glyph-frost',
    cost: 14, cooldown: 0.6, speed: 50, damage: 18, aoe: 3.0, projectile: true, freeze: 2.6,
  },
  {
    id: 'arcane', name: 'Arkanpfeil', key: '3',
    color: '#cf9fff', light: '#a050ff', glyph: 'glyph-arcane',
    cost: 7, cooldown: 0.22, speed: 70, damage: 11, aoe: 1.2, projectile: true,
  },
  {
    id: 'heal', name: 'Heilung', key: '4',
    color: '#9fe8a0', light: '#40d060', glyph: 'glyph-heal',
    cost: 30, cooldown: 5.0, projectile: false, heal: 35,
  },
];

const COMBOS = {
  'fire+frost': { name: 'Dampfdruckwelle', dmgMul: 2.2, aoeMul: 3.2, color: '#cfe8f0' },
  'frost+fire': { name: 'Zersplittern', dmgMul: 2.6, aoeMul: 2.0, color: '#bfe8ff' },
  'fire+arcane': { name: 'Plasma-Explosion', dmgMul: 2.4, aoeMul: 2.6, color: '#ffb0ff' },
  'arcane+fire': { name: 'Plasma-Explosion', dmgMul: 2.4, aoeMul: 2.6, color: '#ffb0ff' },
  'frost+arcane': { name: 'Eisketten-Blitz', dmgMul: 2.0, aoeMul: 2.4, color: '#d0f0ff' },
  'arcane+frost': { name: 'Eisketten-Blitz', dmgMul: 2.0, aoeMul: 2.4, color: '#d0f0ff' },
};

const COMBO_WINDOW = 1.6;

export class SpellSystem {
  constructor(scene, player, world, audio, hud) {
    this.scene = scene;
    this.player = player;
    this.world = world;
    this.audio = audio;
    this.hud = hud;

    this.current = 0;
    this.cooldowns = SPELLS.map(() => 0);
    this.projectiles = [];
    this.effects = [];

    this.lastCastId = null;
    this.lastCastTime = -99;
    this.elapsed = 0;

    // Von main gesetzt: liefert Gegner-Liste; onEnemyHit(enemy, dmg, {freeze})
    this.enemyProvider = () => [];
    this.onCombo = null;

    this._tmpV = new THREE.Vector3();

    document.addEventListener('keydown', (e) => {
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (idx >= 0) this.select(idx);
    });
    document.addEventListener('wheel', (e) => {
      if (this.player.locked) {
        this.select((this.current + (e.deltaY > 0 ? 1 : SPELLS.length - 1)) % SPELLS.length);
      }
    }, { passive: true });

    canvas_registerMouse(this);
  }

  select(idx) {
    if (idx === this.current) return;
    this.current = idx;
    this.hud.selectSpell(idx);
    const s = SPELLS[idx];
    this.staff && this.staff.setColor(s.color, s.light);
    this.audio.uiClick();
  }

  cast(button) {
    if (this.player.dead) return;
    const spell = SPELLS[this.current];
    if (this.cooldowns[this.current] > 0) return;
    if (this.player.mana < spell.cost) {
      this.hud.showHint('Nicht genug Mana!', 1200);
      return;
    }

    this.player.mana -= spell.cost;
    this.cooldowns[this.current] = spell.cooldown;
    this.staff && this.staff.triggerCast();

    // Combo-Erkennung
    const now = this.elapsed;
    let combo = null;
    if (spell.projectile && this.lastCastId && this.lastCastId !== spell.id &&
        now - this.lastCastTime < COMBO_WINDOW) {
      combo = COMBOS[`${this.lastCastId}+${spell.id}`] || null;
    }
    if (spell.projectile) {
      this.lastCastId = spell.id;
      this.lastCastTime = now;
    }

    if (!spell.projectile) {
      this._castHeal(spell);
      return;
    }

    const origin = this.player.camera.getWorldPosition(new THREE.Vector3());
    const dir = this.player.lookDir();
    origin.addScaledVector(dir, 0.7).y -= 0.15;

    this._spawnProjectile(spell, origin, dir, combo);
    this._castSound(spell.id);
  }

  _castSound(id) {
    if (id === 'fire') this.audio.castFire();
    else if (id === 'frost') this.audio.castFrost();
    else if (id === 'arcane') this.audio.castArcane();
  }

  _castHeal(spell) {
    this.player.heal(spell.heal);
    this.audio.castHeal();
    this._spawnBurst(this.player.position.clone(), spell.color, 26, 3.5);
    this.hud.showHint(`+${spell.heal} Leben`, 1200);
  }

  _spawnProjectile(spell, origin, dir, combo) {
    const dmg = spell.damage * (combo ? combo.dmgMul : 1);
    const aoe = Math.min(spell.aoe * (combo ? combo.aoeMul : 1), 8);
    const color = combo ? combo.color : spell.color;
    const lightColor = combo ? combo.color : spell.light;

    const geo = new THREE.IcosahedronGeometry(spell.id === 'arcane' ? 0.12 : 0.2, 1);
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);

    const light = new THREE.PointLight(lightColor, 3, spell.id === 'arcane' ? 6 : 10, 2);
    mesh.add(light);

    // Schweif-Partikel
    const trailCount = spell.id === 'arcane' ? 10 : 22;
    const trailGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(trailCount * 3);
    trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const trailMat = new THREE.PointsMaterial({
      color, size: spell.id === 'arcane' ? 0.1 : 0.18, map: softSprite(),
      transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const trail = new THREE.Points(trailGeo, trailMat);
    trail.frustumCulled = false;

    mesh.position.copy(origin);
    this.scene.add(mesh, trail);

    this.projectiles.push({
      spell, mesh, trail, trailPositions: positions, trailCount, trailIdx: 0,
      vel: dir.clone().multiplyScalar(spell.speed),
      life: 3.0, dmg, aoe, freeze: spell.freeze, combo,
      gravity: spell.id === 'fire' ? 3.5 : 0,
    });
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.gravity) p.vel.y -= p.gravity * dt;

      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6; p.mesh.rotation.y += dt * 4;

      // Schweif nach hinten schieben
      const tp = p.trailPositions;
      const idx = p.trailIdx * 3;
      tp[idx] = p.mesh.position.x;
      tp[idx + 1] = p.mesh.position.y;
      tp[idx + 2] = p.mesh.position.z;
      p.trailIdx = (p.trailIdx + 1) % p.trailCount;
      p.trail.geometry.attributes.position.needsUpdate = true;

      // Treffer-Checks
      const pos = p.mesh.position;
      const groundH = this.world.terrainHeight(pos.x, pos.z);
      let hit = pos.y <= groundH || p.life <= 0;

      if (!hit) {
        for (const enemy of this.enemyProvider()) {
          if (enemy.dead) continue;
          if (pos.distanceToSquared(enemy.position) < (enemy.radius + 0.5) ** 2) {
            hit = true;
            p.directHit = enemy;
            break;
          }
        }
      }

      if (hit) {
        this._detonate(p);
        this.scene.remove(p.mesh, p.trail);
        p.trail.geometry.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  _detonate(p) {
    const pos = p.mesh.position.clone();
    this._spawnBurst(pos, p.combo ? p.combo.color : p.spell.color, p.combo ? 60 : 34, p.aoe);
    this.audio.explode();

    // Schaden im Umkreis
    for (const enemy of this.enemyProvider()) {
      if (enemy.dead) continue;
      const d = pos.distanceTo(enemy.position);
      if (d < p.aoe + enemy.radius) {
        const falloff = 1 - clamp((d - enemy.radius) / p.aoe, 0, 1);
        const dmg = p.dmg * (0.5 + 0.5 * falloff) * (enemy === p.directHit ? 1.35 : 1);
        enemy.hit(dmg, { freeze: p.freeze ? p.freeze * falloff : 0, type: p.spell.id });
      }
    }

    if (p.combo && this.onCombo) this.onCombo(p.combo.name);
  }

  // Expansiver Glüh-Schock + Partikel
  _spawnBurst(pos, color, count, radius) {
    const geo = new THREE.SphereGeometry(0.4, 16, 12);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const shock = new THREE.Mesh(geo, mat);
    shock.position.copy(pos);
    this.scene.add(shock);

    const light = new THREE.PointLight(color, 6, radius * 2.8, 2);
    light.position.copy(pos);
    this.scene.add(light);

    const pgeo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const vels = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y;
      positions[i * 3 + 2] = pos.z;
      const v = new THREE.Vector3(
        Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5
      ).normalize().multiplyScalar(3 + Math.random() * radius * 1.6);
      vels.push(v);
    }
    pgeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pmat = new THREE.PointsMaterial({
      color, size: 0.26, map: softSprite(), transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const particles = new THREE.Points(pgeo, pmat);
    particles.frustumCulled = false;
    this.scene.add(particles);

    this.effects.push({ shock, light, particles, vels, t: 0, dur: 0.7, radius });
  }

  _updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.t += dt;
      const k = e.t / e.dur;

      if (k >= 1) {
        this.scene.remove(e.shock, e.light, e.particles);
        e.shock.geometry.dispose(); e.particles.geometry.dispose();
        this.effects.splice(i, 1);
        continue;
      }

      const scale = 0.35 + k * Math.min(e.radius, 5.5);
      e.shock.scale.setScalar(scale);
      e.shock.material.opacity = 0.55 * (1 - k);
      e.light.intensity = 6 * (1 - k);

      const pos = e.particles.geometry.attributes.position;
      for (let j = 0; j < e.vels.length; j++) {
        e.vels[j].y -= 9 * dt;
        pos.array[j * 3] += e.vels[j].x * dt;
        pos.array[j * 3 + 1] += e.vels[j].y * dt;
        pos.array[j * 3 + 2] += e.vels[j].z * dt;
      }
      pos.needsUpdate = true;
      e.particles.material.opacity = 1 - k;
    }
  }

  update(dt) {
    this.elapsed += dt;
    for (let i = 0; i < this.cooldowns.length; i++) {
      if (this.cooldowns[i] > 0) {
        this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
        const spell = SPELLS[i];
        this.hud.setCooldown(i, this.cooldowns[i] / spell.cooldown);
      }
    }
    this._updateProjectiles(dt);
    this._updateEffects(dt);
    this.staff && this.staff.update(dt, Math.hypot(this.player.velocity.x, this.player.velocity.z));
  }
}

// Linksklick/Rechtsklick wirken Zauber (nur im Pointer Lock)
function canvas_registerMouse(system) {
  document.addEventListener('mousedown', (e) => {
    if (!system.player.locked) return;
    if (e.button === 0) {
      system.cast(0);
    } else if (e.button === 2) {
      // Zweitzauber: nächster nicht-auf-Cooldown-Skill, dann Combo-Chance
      const order = [(system.current + 1) % SPELLS.length, (system.current + 2) % SPELLS.length, (system.current + 3) % SPELLS.length];
      for (const idx of order) {
        if (system.cooldowns[idx] <= 0 && system.player.mana >= SPELLS[idx].cost) {
          const prev = system.current;
          system.current = idx;
          system.staff && system.staff.setColor(SPELLS[idx].color, SPELLS[idx].light);
          system.cast(2);
          system.current = prev;
          system.staff && system.staff.setColor(SPELLS[prev].color, SPELLS[prev].light);
          system.hud.selectSpell(prev);
          break;
        }
      }
    }
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}
