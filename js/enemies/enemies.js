import * as THREE from 'three';
import { makeRng, clamp, lerp } from '../utils/noise.js';
import { softSprite } from '../utils/softSprite.js';

// Kapuzen-Kultisten mit eigener KI: Patrouille → Verfolgung → Angriff (Nahkampf
// oder Schattenblitz) → Tod. Prozedurale Modelle mit Kapuze statt Gesicht.

const ROBE_COLOR = new THREE.Color('#2c2438');
const ROBE_FROZEN = new THREE.Color('#7fb8d8');
const EYE_COLOR = '#ffb84d';

function buildCultistMesh(rng, ranged) {
  const group = new THREE.Group();

  const robeMat = new THREE.MeshStandardMaterial({
    color: ROBE_COLOR.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.06),
    flatShading: true, roughness: 1,
  });

  // Robe (Kegelstumpf)
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 1.3, 7), robeMat);
  robe.position.y = 0.65;
  robe.castShadow = true;
  group.add(robe);

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.55, 7), robeMat);
  torso.position.y = 1.5;
  torso.castShadow = true;
  group.add(torso);

  // Kapuze (verlängerte Kegelhaube statt Gesicht)
  const hoodMat = new THREE.MeshStandardMaterial({
    color: ROBE_COLOR.clone().offsetHSL(0, 0.02, 0.05),
    flatShading: true, roughness: 1,
  });
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 7), hoodMat);
  hood.position.y = 2.05;
  hood.castShadow = true;
  group.add(hood);

  // Gesichtsschatten (dunkle Kugel in der Kapuze) + leuchtende Augen
  const face = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#0a0a12' })
  );
  face.position.set(0, 1.82, 0.12);
  group.add(face);

  const eyeMat = new THREE.MeshBasicMaterial({ color: ranged ? '#c060ff' : EYE_COLOR });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), eyeMat);
    eye.position.set(sx * 0.08, 1.86, 0.27);
    group.add(eye);
  }

  // Arme
  const armGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.7, 5);
  const armL = new THREE.Mesh(armGeo, robeMat);
  const armR = new THREE.Mesh(armGeo, robeMat);
  armL.position.set(-0.33, 1.55, 0.05);
  armR.position.set(0.33, 1.55, 0.05);
  armL.castShadow = armR.castShadow = true;
  group.add(armL, armR);

  if (ranged) {
    // Kugelstab für Schattenblitze
    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5),
      new THREE.MeshStandardMaterial({ color: '#3a2a20', flatShading: true })
    );
    staff.position.set(0.42, 1.5, 0.12);
    staff.rotation.z = -0.15;
    group.add(staff);
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.08, 0),
      new THREE.MeshBasicMaterial({ color: '#c060ff' })
    );
    orb.position.set(0.5, 2.05, 0.12);
    group.add(orb);
  }

  // Kranker Gürtel
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.33, 0.03, 4, 10),
    new THREE.MeshStandardMaterial({ color: '#5e4430', flatShading: true })
  );
  belt.position.y = 1.2;
  belt.rotation.x = Math.PI / 2;
  group.add(belt);

  // Gesundheitsbalken (Billboard)
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.09),
    new THREE.MeshBasicMaterial({ color: '#201018', transparent: true, opacity: 0.7, depthWrite: false })
  );
  const hpFg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.06),
    new THREE.MeshBasicMaterial({ color: '#d05050', depthWrite: false })
  );
  hpBg.position.y = 2.55; hpFg.position.y = 2.55; hpFg.position.z = 0.001;
  const hpGroup = new THREE.Group();
  hpGroup.add(hpBg, hpFg);
  group.add(hpGroup);

  return { group, robeMat, armL, armR, hpGroup, hpFg };
}

class Enemy {
  constructor(manager, x, z, ranged) {
    this.manager = manager;
    this.rng = manager.rng;
    this.ranged = ranged;
    this.radius = 0.6;

    const parts = buildCultistMesh(this.rng, ranged);
    this.mesh = parts.group;
    this.robeMat = parts.robeMat;
    this.armL = parts.armL;
    this.armR = parts.armR;
    this.hpGroup = parts.hpGroup;
    this.hpFg = parts.hpFg;

    this.maxHp = ranged ? 40 : 60;
    this.hp = this.maxHp;
    this.speed = ranged ? 2.6 : 3.8;
    this.damage = ranged ? 9 : 14;
    this.attackRange = ranged ? 16 : 2.1;
    this.windupTime = ranged ? 1.1 : 0.55;
    this.dead = false;
    this.deathTimer = 0;

    this.state = 'patrol';
    this.stateTimer = 0;
    this.attackCooldown = 0;
    this.windup = 0;
    this.freezeTimer = 0;
    this.walkPhase = this.rng() * 10;
    this.patrolTarget = null;
    this.lungeDir = new THREE.Vector3();

    this.position = new THREE.Vector3(x, manager.world.terrainHeight(x, z), z);
    this.yaw = this.rng() * Math.PI * 2;
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;
    this.manager.scene.add(this.mesh);
  }

  hit(dmg, opts = {}) {
    if (this.dead) return;
    this.hp -= dmg;
    this.manager.audio.hitEnemy();
    this.manager.spawnHitParticles(this.position.clone().setY(this.position.y + 1.4), opts.type);

    if (opts.freeze && opts.freeze > 0) this.freezeTimer = Math.max(this.freezeTimer, opts.freeze);

    // Aggro durch Schaden
    if (this.state === 'patrol') this.state = 'chase';

    if (this.hp <= 0) this.die();
  }

  die() {
    this.dead = true;
    this.deathTimer = 1.1;
    this.manager.audio.enemyDie();
    this.manager.spawnDeathBurst(this.position.clone().setY(this.position.y + 1.2));
    this.manager.onEnemyKilled && this.manager.onEnemyKilled(this);
  }

  _frozen() { return this.freezeTimer > 0; }

  update(dt, playerPos) {
    if (this.dead) {
      this.deathTimer -= dt;
      const k = clamp(this.deathTimer / 1.1, 0, 1);
      this.mesh.scale.setScalar(k * 0.95);
      this.mesh.rotation.x = (1 - k) * Math.PI * 0.45;
      this.mesh.position.y = this.manager.world.terrainHeight(this.position.x, this.position.z) - (1 - k) * 0.6;
      this.hpGroup.visible = false;
      return;
    }

    this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.stateTimer -= dt;

    const frozen = this._frozen();
    const speedMul = frozen ? 0.12 : 1;
    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.position);
    toPlayer.y = 0;
    const distToPlayer = toPlayer.length();

    // Einfaches Sehen: Distanz (nachts wacher) — braucht keine Sichtröße
    const detect = this.manager.detectRadius;
    let targetSpeed = 0;

    if (this.state === 'patrol') {
      if (!this.patrolTarget || this.stateTimer <= 0) {
        const a = this.rng() * Math.PI * 2;
        const r = 4 + this.rng() * 14;
        this.patrolTarget = new THREE.Vector3(
          this.position.x + Math.cos(a) * r, 0, this.position.z + Math.sin(a) * r
        );
        this.stateTimer = 4 + this.rng() * 5;
      }
      const toT = new THREE.Vector3().subVectors(this.patrolTarget, this.position);
      toT.y = 0;
      if (toT.length() > 1.2) {
        targetSpeed = this.speed * 0.35;
        this.yaw = Math.atan2(toT.x, toT.z);
        this._move(toT.normalize(), targetSpeed * speedMul, dt);
      }
      if (distToPlayer < detect) {
        this.state = 'chase';
        this.stateTimer = 12;
      }
    } else if (this.state === 'chase') {
      if (distToPlayer > detect * 1.8) {
        this.state = 'patrol';
      } else if (distToPlayer < this.attackRange) {
        this.state = 'attack';
        this.windup = this.windupTime;
        this.lungeDir.copy(toPlayer.normalize());
        this.yaw = Math.atan2(toPlayer.x, toPlayer.z);
      } else {
        targetSpeed = this.speed;
        this.yaw = Math.atan2(toPlayer.x, toPlayer.z);
        this._move(toPlayer.normalize(), targetSpeed * speedMul, dt);
      }
    } else if (this.state === 'attack') {
      this.yaw = Math.atan2(toPlayer.x, toPlayer.z);
      if (this.windup > 0) {
        this.windup -= dt * (frozen ? 0.3 : 1);
        // Arme heben sich beim Aufziehen
        const k = 1 - this.windup / this.windupTime;
        this.armR.rotation.x = -2.2 * k;
        if (this.ranged) this.armL.rotation.x = -2.2 * k;
        if (this.windup <= 0) this._executeAttack(distToPlayer);
      } else {
        this.armR.rotation.x = lerp(this.armR.rotation.x, 0, dt * 8);
        this.armL.rotation.x = lerp(this.armL.rotation.x, 0, dt * 8);
        if (this.attackCooldown <= 0) {
          this.state = distToPlayer < this.attackRange * 1.05 ? 'attack' : 'chase';
          if (this.state === 'attack') {
            this.windup = this.windupTime;
            this.lungeDir.copy(toPlayer.clone().normalize());
          }
        } else {
          // Abstand halten / leicht zurückweichen
          const away = distToPlayer < (this.ranged ? 7 : 1.6) ? -0.6 : 0;
          this._move(toPlayer.normalize(), this.speed * 0.4 * away * speedMul, dt);
        }
      }
    }

    // Terrain anpassen
    this.position.y = this.manager.world.terrainHeight(this.position.x, this.position.z);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;

    // Gefroren: Tönung + Eispartikel-Optik
    if (frozen) {
      this.robeMat.color.lerp(ROBE_FROZEN, dt * 6);
      this.mesh.position.y += 0.04;
    } else {
      this.robeMat.color.lerp(ROBE_COLOR, dt * 3);
    }

    // Lauf-Animation
    const moving = targetSpeed > 0.1;
    this.walkPhase += dt * (moving ? targetSpeed * 2.6 : 1.2);
    const swing = moving ? Math.sin(this.walkPhase) * 0.5 : Math.sin(this.walkPhase) * 0.06;
    this.armL.rotation.x = lerp(this.armL.rotation.x, swing - (this.state === 'attack' && this.ranged ? 2.2 : 0), dt * 8);
    if (!(this.state === 'attack' && this.windup > 0)) {
      this.armR.rotation.x = lerp(this.armR.rotation.x, -swing, dt * 8);
    }
    this.mesh.position.y += Math.abs(Math.sin(this.walkPhase)) * 0.06 * (moving ? 1 : 0.2);

    // Gesundheitsbalken zur Kamera drehen
    this.hpGroup.quaternion.copy(this.manager.camera.quaternion);
    this.hpGroup.quaternion.premultiply(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this.yaw)
    );
    const hpK = clamp(this.hp / this.maxHp, 0, 1);
    this.hpFg.scale.x = Math.max(0.001, hpK);
    this.hpFg.position.x = -(1 - hpK) * 0.43;
    this.hpGroup.visible = hpK < 1 || distToPlayer < 20;
  }

  _executeAttack(distToPlayer) {
    this.attackCooldown = this.ranged ? 2.4 : 1.4;
    if (this.ranged) {
      this.manager.spawnShadowBolt(this.position.clone().setY(this.position.y + 1.6), this.lungeDir.clone(), this.damage);
    } else if (distToPlayer < this.attackRange + 0.6) {
      this.manager.player.damage(this.damage);
    }
    this.state = 'chase';
    this.stateTimer = 8;
  }

  _move(dir, speed, dt) {
    const nx = this.position.x + dir.x * speed * dt;
    const nz = this.position.z + dir.z * speed * dt;
    // Kollider anderer Gegner grob vermeiden
    const pos = this.manager.world.resolveCollisions(new THREE.Vector3(nx, 0, nz), this.radius * 0.7);
    this.position.x = pos.x;
    this.position.z = pos.z;
  }
}

export class EnemyManager {
  constructor(scene, world, player, camera, audio, hud) {
    this.scene = scene;
    this.world = world;
    this.player = player;
    this.camera = camera;
    this.audio = audio;
    this.hud = hud;

    this.rng = makeRng(98765);
    this.list = [];
    this.bolts = [];
    this.particles = [];

    this.maxEnemies = 10;
    this.detectRadius = 26;
    this.spawnTimer = 2;

    this.onEnemyKilled = null;
  }

  setNight(isNight) {
    this.detectRadius = isNight ? 38 : 26;
    this.maxEnemies = isNight ? 16 : 10;
  }

  update(dt) {
    // Spawner: nur weit weg vom Spieler
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.list.filter((e) => !e.dead).length < this.maxEnemies) {
      this.spawnTimer = 2.5 + this.rng() * 3;
      const spot = this._spawnSpot();
      if (spot) {
        const ranged = this.rng() < 0.35;
        this.list.push(new Enemy(this, spot.x, spot.z, ranged));
      }
    }

    // Tote aufräumen
    this.list = this.list.filter((e) => {
      if (e.dead && e.deathTimer <= 0) {
        this.scene.remove(e.mesh);
        return false;
      }
      return true;
    });

    for (const e of this.list) e.update(dt, this.player.position);
    this._updateBolts(dt);
    this._updateParticles(dt);
  }

  _spawnSpot() {
    for (let tries = 0; tries < 30; tries++) {
      const a = this.rng() * Math.PI * 2;
      const r = 35 + this.rng() * 70;
      const x = this.player.position.x + Math.cos(a) * r;
      const z = this.player.position.z + Math.sin(a) * r;
      if (Math.hypot(x, z) > 300) continue;
      const h = this.world.terrainHeight(x, z);
      if (h < 0.5 || h > 30) continue;
      if (this.world.terrain.slopeAt(x, z) > 0.4) continue;
      return { x, z };
    }
    return null;
  }

  aliveCount() { return this.list.filter((e) => !e.dead).length; }

  spawnAt(x, z, ranged = false) {
    const enemy = new Enemy(this, x, z, ranged);
    this.list.push(enemy);
    return enemy;
  }

  // ------ Schattenblitze der Kultisten ------
  spawnShadowBolt(origin, dir, damage) {
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: '#c060ff' })
    );
    mesh.position.copy(origin);
    mesh.add(new THREE.PointLight('#a040ff', 2, 6, 2));
    this.scene.add(mesh);
    this.bolts.push({ mesh, vel: dir.normalize().multiplyScalar(22), damage, life: 3 });
    this.audio.castArcane();
  }

  _updateBolts(dt) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += dt * 10;

      const pos = b.mesh.position;
      let kill = b.life <= 0 || pos.y <= this.world.terrainHeight(pos.x, pos.z);

      if (!kill && pos.distanceTo(this.player.camera.position) < 1.1) {
        this.player.damage(b.damage);
        kill = true;
      }

      if (kill) {
        this.spawnHitParticles(pos.clone(), 'dark');
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }
  }

  // ------ kleine Partikel-Effekte ------
  _spawnParticles(pos, color, count, speed, size = 0.12, life = 0.6) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const vels = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x; positions[i * 3 + 1] = pos.y; positions[i * 3 + 2] = pos.z;
      vels.push(new THREE.Vector3(
        Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5
      ).normalize().multiplyScalar(speed * (0.5 + Math.random())));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color, size: size * 1.3, map: softSprite(), transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.particles.push({ points, vels, t: 0, life });
  }

  spawnHitParticles(pos, type) {
    const color = type === 'fire' ? '#ff8844' : type === 'frost' ? '#a0e0ff' : type === 'dark' ? '#a050ff' : '#ffdd88';
    this._spawnParticles(pos, color, 10, 4);
  }

  spawnDeathBurst(pos) {
    this._spawnParticles(pos, '#b090ff', 24, 6, 0.16, 0.9);
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) {
        this.scene.remove(p.points);
        p.points.geometry.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const pos = p.points.geometry.attributes.position;
      for (let j = 0; j < p.vels.length; j++) {
        p.vels[j].y -= 7 * dt;
        pos.array[j * 3] += p.vels[j].x * dt;
        pos.array[j * 3 + 1] += p.vels[j].y * dt;
        pos.array[j * 3 + 2] += p.vels[j].z * dt;
      }
      pos.needsUpdate = true;
      p.points.material.opacity = 1 - k;
    }
  }
}
