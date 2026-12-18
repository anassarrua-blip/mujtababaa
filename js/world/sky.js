import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../utils/noise.js';

const SKY_VERT = `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// Stilisierter Gradient-Himmel mit Sonne, Mond und Sternen
const SKY_FRAG = `
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uDayFactor;      // 0 = Nacht, 1 = Tag
uniform float uTime;
uniform vec3 uZenithDay;
uniform vec3 uHorizonDay;
uniform vec3 uZenithNight;
uniform vec3 uHorizonNight;
uniform vec3 uSunColor;
varying vec3 vWorldPos;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 dir = normalize(vWorldPos);
  float h = clamp(dir.y, -0.05, 1.0);

  vec3 zenith = mix(uZenithNight, uZenithDay, uDayFactor);
  vec3 horizon = mix(uHorizonNight, uHorizonDay, uDayFactor);
  vec3 col = mix(horizon, zenith, pow(max(h, 0.0), 0.62));

  // Sonnen-Glow + Disc
  float sunDot = max(dot(dir, uSunDir), 0.0);
  col += uSunColor * pow(sunDot, 350.0) * 2.2;                 // Disc
  col += uSunColor * pow(sunDot, 8.0) * 0.35 * uDayFactor;     // Glow tagsüber
  col += uSunColor * pow(sunDot, 3.0) * 0.12;                  // Dämmer-Schimmer

  // Mond
  float moonDot = max(dot(dir, uMoonDir), 0.0);
  col += vec3(0.85, 0.88, 1.0) * pow(moonDot, 900.0) * 1.6 * (1.0 - uDayFactor);
  col += vec3(0.5, 0.55, 0.75) * pow(moonDot, 20.0) * 0.12 * (1.0 - uDayFactor);

  // Sterne (nachts)
  float starMask = (1.0 - uDayFactor) * smoothstep(0.02, 0.25, dir.y);
  vec3 cell = floor(dir * 220.0);
  float star = hash(cell);
  float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + star * 40.0);
  col += vec3(0.9, 0.92, 1.0) * step(0.9975, star) * twinkle * starMask * 1.4;

  gl_FragColor = vec4(col, 1.0);
}
`;

const DAY_KEYS = {
  // Minutenwert 0..1440 → Farben
  zenithDay: new THREE.Color('#3d78c8'),
  horizonDay: new THREE.Color('#a8c8e0'),
  zenithNight: new THREE.Color('#060a1c'),
  horizonNight: new THREE.Color('#101a30'),
};

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.timeOfDay = 8.5 * 60;      // Minuten, Start 08:30
    this.dayLengthSec = 480;        // ein voller Tag in 8 Realminuten
    this.timeScale = 1;

    this.sunLight = new THREE.DirectionalLight(0xfff2d8, 2.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 400;
    const S = 90;
    this.sunLight.shadow.camera.left = -S;
    this.sunLight.shadow.camera.right = S;
    this.sunLight.shadow.camera.top = S;
    this.sunLight.shadow.camera.bottom = -S;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.6;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.moonLight = new THREE.DirectionalLight(0x8ea0d8, 0.0);
    scene.add(this.moonLight);

    this.hemi = new THREE.HemisphereLight(0xbdd4e8, 0x4a4636, 0.9);
    scene.add(this.hemi);

    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uDayFactor: { value: 1 },
      uTime: { value: 0 },
      uZenithDay: { value: DAY_KEYS.zenithDay.clone() },
      uHorizonDay: { value: DAY_KEYS.horizonDay.clone() },
      uZenithNight: { value: DAY_KEYS.zenithNight.clone() },
      uHorizonNight: { value: DAY_KEYS.horizonNight.clone() },
      uSunColor: { value: new THREE.Color('#ffe8b0') },
    };

    const geo = new THREE.SphereGeometry(1200, 32, 20);
    const mat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.fog = new THREE.Fog('#a8c8e0', 60, 400);
    scene.fog = this.fog;

    this.stormAmount = 0;           // 0..1, wird vom Wetter gesetzt
    this._stormZenith = new THREE.Color('#46525e');
    this._stormHorizon = new THREE.Color('#6b7580');
    this._tmpColor = new THREE.Color();
    this._warmSun = new THREE.Color('#ff9c50');
    this._whiteSun = new THREE.Color('#fff2d8');
    this._duskColor = new THREE.Color('#e8926a');
    this._duskFog = new THREE.Color('#c86a50');
    this._horizonCol = new THREE.Color();

    this._sunDir = new THREE.Vector3();
    this._moonDir = new THREE.Vector3();
    this._sunOffset = new THREE.Vector3();
    this._moonOffset = new THREE.Vector3();
    this.isNight = false;
  }

  get dayFactor() { return this.uniforms.uDayFactor.value; }

  update(dt, cameraPos, shadowDistance = 80) {
    this.timeOfDay = (this.timeOfDay + dt * (1440 / this.dayLengthSec) * this.timeScale) % 1440;

    // Sonnenbahn: 06:00 Aufgang, 19:30 Untergang
    const t = this.timeOfDay;
    const dayAngle = ((t - 360) / 1440) * Math.PI * 2;   // 06:00 => 0
    const sunElev = Math.sin(dayAngle);
    const sunAzim = Math.cos(dayAngle);

    this._sunDir.set(sunAzim * 0.8, sunElev, sunAzim * 0.35 + 0.3).normalize();
    this._moonDir.copy(this._sunDir).multiplyScalar(-1);

    this.uniforms.uSunDir.value.copy(this._sunDir);
    this.uniforms.uMoonDir.value.copy(this._moonDir);
    this.uniforms.uTime.value += dt;

    const dayF = smoothstep(-0.12, 0.18, sunElev);
    this.uniforms.uDayFactor.value = dayF;

    // Sonnenfarbe: warm am Horizont
    this.uniforms.uSunColor.value.copy(this._warmSun).lerp(this._whiteSun, smoothstep(0.0, 0.35, sunElev));

    // Sonnenschein-Intensität
    const sunUp = clamp(sunElev * 4.0, 0, 1);
    this.sunLight.intensity = sunUp * 2.6;
    this.sunLight.color.copy(this.uniforms.uSunColor.value);
    this.moonLight.intensity = (1 - dayF) * 0.35;

    this.hemi.intensity = lerp(0.28, 0.95, dayF);

    // Sturm/Regen: Himmel abdunkeln
    const storm = clamp(this.stormAmount, 0, 1);
    this.uniforms.uZenithDay.value.copy(DAY_KEYS.zenithDay).lerp(this._stormZenith, storm * 0.8);
    const dayHorizon = this._tmpColor.copy(DAY_KEYS.horizonDay).lerp(this._stormHorizon, storm * 0.8);

    // Dämmerung: Horizont warm einfärben (breitere warme Zone)
    const duskMix = Math.max(0, 1 - Math.abs(sunElev) * 2.4);
    this.uniforms.uHorizonDay.value.copy(dayHorizon).lerp(this._duskColor, duskMix * 0.55);

    // Fog folgt Horizontfarbe (inkl. Dämmer-Warmton)
    this._horizonCol.copy(DAY_KEYS.horizonNight)
      .lerp(this.uniforms.uHorizonDay.value, dayF);
    this._horizonCol.lerp(this._duskFog, duskMix * 0.4);
    this.fog.color.copy(this._horizonCol);
    this.fog.near = 60;
    this.fog.far = 400;

    this.isNight = dayF < 0.35;

    // Sturm dämpft Sonnen- und Ambientlicht
    this.sunLight.intensity *= 1 - storm * 0.55;
    this.hemi.intensity *= 1 - storm * 0.3;

    // Sonne/Mond folgen dem Spieler, damit Schatten erhalten bleiben
    this._sunOffset.copy(this._sunDir).multiplyScalar(180);
    this.sunLight.position.copy(cameraPos).add(this._sunOffset);
    this.sunLight.target.position.copy(cameraPos);
    this._moonOffset.copy(this._moonDir).multiplyScalar(180);
    this.moonLight.position.copy(cameraPos).add(this._moonOffset);
    this.moonLight.target.position.copy(cameraPos);

    this.shadowExtent = shadowDistance;
    const S = shadowDistance;
    const cam = this.sunLight.shadow.camera;
    if (cam.right !== S) {
      cam.left = -S; cam.right = S; cam.top = S; cam.bottom = -S;
      cam.updateProjectionMatrix();
    }
  }

  setShadowQuality(enabled, mapSize) {
    this.sunLight.castShadow = enabled;
    if (this.sunLight.shadow.map && this.sunLight.shadow.mapSize.x !== mapSize) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.sunLight.shadow.mapSize.set(mapSize, mapSize);
  }

  clockLabel() {
    const h = Math.floor(this.timeOfDay / 60);
    const m = Math.floor(this.timeOfDay % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
