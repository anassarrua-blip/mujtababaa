// Seeded value-noise + fBm, keine externen Abhängigkeiten.

export function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Permutationstabelle für Value-Noise
export class Noise2D {
  constructor(seed = 1337) {
    const rng = makeRng(seed);
    this.perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  hash(ix, iz) {
    return this.perm[(this.perm[ix & 255] + (iz & 255)) & 255] / 255;
  }

  smooth(t) { return t * t * (3 - 2 * t); }

  value(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const sx = this.smooth(fx), sz = this.smooth(fz);
    const v00 = this.hash(ix, iz), v10 = this.hash(ix + 1, iz);
    const v01 = this.hash(ix, iz + 1), v11 = this.hash(ix + 1, iz + 1);
    return (v00 + (v10 - v00) * sx) * (1 - sz) + (v01 + (v11 - v01) * sx) * sz;
  }

  fbm(x, z, octaves = 5, lacunarity = 2.0, gain = 0.5) {
    let amp = 0.5, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.value(x * freq, z * freq);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  ridged(x, z, octaves = 4) {
    let amp = 0.5, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.value(x * freq, z * freq) * 2 - 1);
      sum += amp * n * n;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }
}

export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
