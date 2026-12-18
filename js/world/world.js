import * as THREE from 'three';
import { Terrain, WORLD_RADIUS } from './terrain.js';
import { Sky } from './sky.js';
import { Decor } from './decor.js';
import { clamp } from '../utils/noise.js';

export class World {
  constructor(scene, settings) {
    this.scene = scene;
    this.settings = settings;

    this.terrain = new Terrain();
    this.sky = new Sky(scene);
    this.decor = new Decor(this.terrain);

    this.terrain.build(scene);
    this.decor.build(scene);
    this.applyQuality(settings.preset());
  }

  applyQuality(preset) {
    this.sky.setShadowQuality(preset.shadows, preset.shadowMapSize);
    this.sky.fog.far = this.settings.get('viewDistance');
    this.shadowDistance = preset.shadowDistance;
  }

  terrainHeight(x, z) { return this.terrain.height(x, z); }

  // Kreiskollider-Prüfung: liefert korrigierte Position
  resolveCollisions(pos, radius = 0.5) {
    for (const c of this.decor.collisionProviders) {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const minD = c.radius + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (minD - d) / d;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
    // Weltgrenze (unsichtbare Barriere am Gebirgsrand)
    const r = Math.sqrt(pos.x * pos.x + pos.z * pos.z);
    const maxR = WORLD_RADIUS - 6;
    if (r > maxR) {
      pos.x *= maxR / r;
      pos.z *= maxR / r;
    }
    return pos;
  }

  update(dt, elapsed, cameraPos) {
    this.sky.update(dt, cameraPos, this.shadowDistance || 80);
    this.sky.mesh.position.copy(cameraPos);
    this.decor.update(dt, this.sky.dayFactor, this.sky.stormAmount);
    this.terrain.animateWater(elapsed);
  }

  isNight() { return this.sky.isNight; }
  clockLabel() { return this.sky.clockLabel(); }
  dayFactor() { return this.sky.dayFactor; }
}
