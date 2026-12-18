import * as THREE from 'three';
import { Noise2D, smoothstep, clamp, lerp } from '../utils/noise.js';

export const WORLD_SIZE = 700;          // Kantenlänge des Terrains
export const WORLD_RADIUS = 320;        // spielbarer Radius
const SEGMENTS = 160;
export const WATER_LEVEL = 0.0;
const VILLAGE_RADIUS = 42;
const VILLAGE_HEIGHT = 3.0;

export class Terrain {
  constructor(seed = 20240613) {
    this.noise = new Noise2D(seed);
    this.detail = new Noise2D(seed + 77);
  }

  // Kanonische Höhenfunktion — wird von Spieler, Gegnern und Deko geteilt.
  height(x, z) {
    const n = this.noise;
    const d = this.detail;

    let h = (n.fbm(x * 0.0055, z * 0.0055, 5) - 0.42) * 34;
    h += (d.fbm(x * 0.035, z * 0.035, 3) - 0.5) * 3.2;

    // Gebirge am Weltrand
    const r = Math.sqrt(x * x + z * z);
    const mountainMask = smoothstep(200, 315, r);
    if (mountainMask > 0) {
      h += n.ridged(x * 0.004 + 100, z * 0.004 - 50, 4) * 85 * mountainMask;
    }

    // sanfte Senken für Seen
    const lakeNoise = n.fbm(x * 0.0035 + 400, z * 0.0035 + 400, 3);
    const lakeMask = smoothstep(0.62, 0.78, lakeNoise);
    h = lerp(h, -6, lakeMask * 0.9);

    // Dorfkessel glätten
    const villageMask = 1 - smoothstep(VILLAGE_RADIUS * 0.55, VILLAGE_RADIUS * 1.4, r);
    h = lerp(h, VILLAGE_HEIGHT, villageMask);

    return h;
  }

  normalAt(x, z, eps = 1.2) {
    const hL = this.height(x - eps, z), hR = this.height(x + eps, z);
    const hD = this.height(x, z - eps), hU = this.height(x, z + eps);
    return new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();
  }

  slopeAt(x, z) {
    const nrm = this.normalAt(x, z);
    return 1 - nrm.y; // 0 = flach
  }

  build(scene) {
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    const COL_DEEP = new THREE.Color('#3a4a3f');
    const COL_SAND = new THREE.Color('#c8b47a');
    const COL_GRASS = new THREE.Color('#5c9e4a');
    const COL_GRASS2 = new THREE.Color('#4a8a3e');
    const COL_DRY = new THREE.Color('#8fa054');
    const COL_ROCK = new THREE.Color('#7a7468');
    const COL_SNOW = new THREE.Color('#e8ecf2');

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = this.height(x, z);
      pos.setY(i, h);

      const slope = this.slopeAt(x, z);
      const vary = this.detail.value(x * 0.08, z * 0.08);

      if (h < WATER_LEVEL + 0.6) {
        c.copy(COL_SAND);
      } else if (h > 42) {
        c.copy(COL_SNOW);
      } else {
        c.copy(COL_GRASS).lerp(COL_GRASS2, vary);
        if (h > 18) c.lerp(COL_DRY, smoothstep(18, 34, h));
        if (slope > 0.25) c.lerp(COL_ROCK, smoothstep(0.25, 0.5, slope));
        if (h < 2.2) c.lerp(COL_DEEP, smoothstep(2.2, 0.6, h) * 0.5);
      }

      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.95,
      metalness: 0.0,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'terrain';
    scene.add(this.mesh);

    this.buildWater(scene);
  }

  buildWater(scene) {
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 48, 48);
    geo.rotateX(-Math.PI / 2);

    this.waterUniforms = {
      uTime: { value: 0 },
    };

    this.waterMat = new THREE.MeshStandardMaterial({
      color: '#2a6a8a',
      transparent: true,
      opacity: 0.78,
      roughness: 0.15,
      metalness: 0.35,
      flatShading: true,
    });

    this.waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterUniforms.uTime;
      shader.vertexShader = `
        uniform float uTime;
      ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wave = sin(position.x * 0.08 + uTime * 1.1) * 0.22
                   + cos(position.z * 0.06 + uTime * 0.8) * 0.22;
        transformed.y += wave;`
      );
    };

    this.water = new THREE.Mesh(geo, this.waterMat);
    this.water.position.y = WATER_LEVEL;
    this.water.name = 'water';
    scene.add(this.water);
  }

  animateWater(t) {
    this.waterUniforms.uTime.value = t;
  }
}
