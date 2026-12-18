import * as THREE from 'three';
import { makeRng } from '../utils/noise.js';
import { WORLD_RADIUS } from './terrain.js';

// Stilisierte Vegetation, Felsen, Dorf und Wolken — alles prozedural, Instancing für Performance.

export class Decor {
  constructor(terrain, seed = 4242) {
    this.terrain = terrain;
    this.rng = makeRng(seed);
    this.group = new THREE.Group();
    this.lanternLights = [];
    this.clouds = [];
    this.collisionProviders = [];   // {x, z, radius} Kreiskollider (Bäume, Häuser, Brunnen)
  }

  build(scene) {
    this.buildTrees(scene);
    this.buildRocks(scene);
    this.buildGrass(scene);
    this.buildVillage(scene);
    this.buildClouds(scene);
    scene.add(this.group);
  }

  _randomSpot(minH, maxH, maxSlope, rMin, rMax) {
    for (let tries = 0; tries < 40; tries++) {
      const a = this.rng() * Math.PI * 2;
      const r = rMin + this.rng() * (rMax - rMin);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = this.terrain.height(x, z);
      if (h < minH || h > maxH) continue;
      if (this.terrain.slopeAt(x, z) > maxSlope) continue;
      return { x, y: h, z };
    }
    return null;
  }

  buildTrees(scene) {
    const COUNT = 420;

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 2.6, 6);
    trunkGeo.translate(0, 1.3, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4a32', flatShading: true, roughness: 1 });

    const canopyGeo = new THREE.IcosahedronGeometry(1.6, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, COUNT);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, COUNT * 2);
    trunks.castShadow = true; trunks.receiveShadow = true;
    canopies.castShadow = true;

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const col = new THREE.Color();
    const greens = ['#4e8c3f', '#5f9e46', '#3f7a38', '#6aa64e', '#87a04a'];

    let placed = 0, ci = 0;
    while (placed < COUNT) {
      const spot = this._randomSpot(1.5, 24, 0.35, 48, WORLD_RADIUS - 30);
      if (!spot) break;
      const s = 0.7 + this.rng() * 0.9;
      const rot = this.rng() * Math.PI * 2;

      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      m.compose(pos.set(spot.x, spot.y, spot.z), q, scl.set(s, s * (0.85 + this.rng() * 0.5), s));
      trunks.setMatrixAt(placed, m);

      const canopyColor = new THREE.Color(greens[Math.floor(this.rng() * greens.length)]);
      // untere + obere Kuppel
      m.compose(pos.set(spot.x, spot.y + 2.6 * s, spot.z), q, scl.set(s * 1.25, s * 1.05, s * 1.25));
      canopies.setMatrixAt(ci, m);
      col.copy(canopyColor).offsetHSL(0, 0, 0.03 * this.rng());
      canopies.setColorAt(ci, col); ci++;

      m.compose(pos.set(spot.x, spot.y + 3.9 * s, spot.z), q, scl.set(s * 0.85, s * 0.8, s * 0.85));
      canopies.setMatrixAt(ci, m);
      col.copy(canopyColor).offsetHSL(0, 0, 0.07);
      canopies.setColorAt(ci, col); ci++;

      this.collisionProviders.push({ x: spot.x, z: spot.z, radius: 0.75 * s });
      placed++;
    }

    trunks.count = placed;
    canopies.count = ci;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    this.group.add(trunks, canopies);
  }

  buildRocks(scene) {
    const COUNT = 160;
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#8a857a', flatShading: true, roughness: 1 });
    const rocks = new THREE.InstancedMesh(geo, mat, COUNT);
    rocks.castShadow = true; rocks.receiveShadow = true;

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const pos = new THREE.Vector3();
    let placed = 0;

    while (placed < COUNT) {
      const spot = this._randomSpot(-2, 60, 0.9, 20, WORLD_RADIUS - 10);
      if (!spot) break;
      const s = 0.5 + this.rng() * 2.2;
      q.setFromEuler(new THREE.Euler(this.rng() * 3, this.rng() * 3, this.rng() * 3));
      m.compose(pos.set(spot.x, spot.y - s * 0.3, spot.z), q, scl.set(s, s * 0.8, s));
      rocks.setMatrixAt(placed, m);
      if (s > 1.4) this.collisionProviders.push({ x: spot.x, z: spot.z, radius: s * 0.9 });
      placed++;
    }

    rocks.count = placed;
    rocks.instanceMatrix.needsUpdate = true;
    this.group.add(rocks);
  }

  buildGrass(scene) {
    const COUNT = 900;
    const bladeGeo = new THREE.ConeGeometry(0.09, 0.85, 4);
    bladeGeo.translate(0, 0.42, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#6aa855', flatShading: true, roughness: 1 });
    const grass = new THREE.InstancedMesh(bladeGeo, mat, COUNT);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const pos = new THREE.Vector3();
    let placed = 0;

    while (placed < COUNT) {
      const spot = this._randomSpot(0.8, 16, 0.3, 6, WORLD_RADIUS - 40);
      if (!spot) break;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rng() * Math.PI);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (this.rng() - 0.5) * 0.5));
      const s = 0.7 + this.rng() * 1.1;
      m.compose(pos.set(spot.x, spot.y, spot.z), q, scl.set(s, s * (0.8 + this.rng() * 0.8), s));
      grass.setMatrixAt(placed, m);
      placed++;
    }

    grass.count = placed;
    grass.instanceMatrix.needsUpdate = true;
    this.group.add(grass);
  }

  buildVillage(scene) {
    const rng = this.rng;
    const wallMat = new THREE.MeshStandardMaterial({ color: '#d8cbb0', flatShading: true, roughness: 0.95 });
    const wallMat2 = new THREE.MeshStandardMaterial({ color: '#cbb99a', flatShading: true, roughness: 0.95 });
    const beamMat = new THREE.MeshStandardMaterial({ color: '#5e4430', flatShading: true, roughness: 1 });
    const roofMats = [
      new THREE.MeshStandardMaterial({ color: '#a0522d', flatShading: true, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: '#8a4630', flatShading: true, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: '#7a6252', flatShading: true, roughness: 0.9 }),
    ];
    const doorMat = new THREE.MeshStandardMaterial({ color: '#4a3423', flatShading: true, roughness: 1 });
    const windowMat = new THREE.MeshStandardMaterial({ color: '#2a2a38', emissive: '#ffb84d', emissiveIntensity: 0.0 });

    const housePositions = [];
    const houseCount = 7;

    for (let i = 0; i < houseCount; i++) {
      const a = (i / houseCount) * Math.PI * 2 + rng() * 0.5;
      const r = 16 + rng() * 14;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = this.terrain.height(x, z);
      housePositions.push({ x, y, z, rot: -a + Math.PI / 2 + (rng() - 0.5) * 0.4 });

      const g = new THREE.Group();
      const w = 4 + rng() * 2.5, d = 3.5 + rng() * 2, h = 2.6 + rng() * 0.8;

      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rng() > 0.5 ? wallMat : wallMat2);
      walls.position.y = h / 2;
      walls.castShadow = true; walls.receiveShadow = true;
      g.add(walls);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.2 + rng() * 0.8, 4), roofMats[i % 3]);
      roof.position.y = h + 1.1;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);

      // Fachwerkbalken
      for (let b = 0; b < 3; b++) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.16), beamMat);
        beam.position.set(-w / 2 + 0.08 + (b * (w - 0.2)) / 2, h / 2, d / 2 + 0.02);
        g.add(beam);
      }

      const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.1), doorMat);
      door.position.set(0, 0.75, d / 2 + 0.06);
      g.add(door);

      const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.08), windowMat);
      win.position.set(w / 4, h * 0.6, d / 2 + 0.06);
      g.add(win);

      g.position.set(x, y, z);
      g.rotation.y = housePositions[i].rot;
      this.group.add(g);
      this.collisionProviders.push({ x, z, radius: Math.max(w, d) * 0.75 });
    }

    // Brunnen in der Dorfmitte
    const well = new THREE.Group();
    const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: '#8a8578', flatShading: true, roughness: 1 }));
    wellBase.position.y = 0.55;
    wellBase.castShadow = true;
    well.add(wellBase);
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.2, 6), roofMats[0]);
    wellRoof.position.y = 3.1;
    wellRoof.castShadow = true;
    well.add(wellRoof);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.4, 0.15), beamMat);
      post.position.set(sx * 1.1, 1.7, 0);
      well.add(post);
    }
    well.position.set(0, this.terrain.height(0, 0), 0);
    this.group.add(well);
    this.collisionProviders.push({ x: 0, z: 0, radius: 1.9 });

    // Laternen mit nächtlichen Punktlichtern
    const lanternPositions = [
      [8, 8], [-9, 6], [6, -10], [-8, -9], [0, 14], [13, 0],
    ];
    for (const [lx, lz] of lanternPositions) {
      const y = this.terrain.height(lx, lz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.8, 6), beamMat);
      post.position.set(lx, y + 1.4, lz);
      post.castShadow = true;
      this.group.add(post);

      const glass = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), windowMat.clone());
      glass.position.set(lx, y + 2.9, lz);
      this.group.add(glass);

      const light = new THREE.PointLight('#ffb050', 0, 14, 2);
      light.position.set(lx, y + 3.0, lz);
      this.group.add(light);
      this.lanternLights.push(light);

      this.collisionProviders.push({ x: lx, z: lz, radius: 0.4 });
    }

    this.windowMat = windowMat;
  }

  buildClouds(scene) {
    const COUNT = 16;
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff', flatShading: true, roughness: 1,
      emissive: '#9aa4b8', emissiveIntensity: 0.5,
      transparent: true, opacity: 0.85, fog: false,
    });
    this.cloudMat = mat;
    for (let i = 0; i < COUNT; i++) {
      const cloud = new THREE.Group();
      const blobs = 3 + Math.floor(this.rng() * 3);
      for (let b = 0; b < blobs; b++) {
        const s = 5 + this.rng() * 9;
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), mat);
        blob.position.set((this.rng() - 0.5) * 18, (this.rng() - 0.5) * 4, (this.rng() - 0.5) * 14);
        blob.scale.y = 0.45;
        cloud.add(blob);
      }
      const a = this.rng() * Math.PI * 2;
      const r = 60 + this.rng() * 220;
      cloud.position.set(Math.cos(a) * r, 85 + this.rng() * 40, Math.sin(a) * r);
      cloud.userData.speed = 1.2 + this.rng() * 1.6;
      this.clouds.push(cloud);
      this.group.add(cloud);
    }
  }

  update(dt, dayFactor, stormAmount = 0) {
    for (const cloud of this.clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 340) cloud.position.x = -340;
    }

    // Laternen & Fenster leuchten nachts
    const glow = Math.pow(1 - dayFactor, 1.5);
    for (const l of this.lanternLights) l.intensity = glow * 2.4;
    if (this.windowMat) this.windowMat.emissiveIntensity = glow * 1.6;

    // Wolken nachts und bei Sturm abdunkeln
    const storm = Math.min(1, Math.max(0, stormAmount));
    this.cloudMat.emissiveIntensity = (0.12 + 0.4 * dayFactor) * (1 - storm * 0.65);
    this.cloudMat.color.setScalar(1 - storm * 0.45);
  }
}
