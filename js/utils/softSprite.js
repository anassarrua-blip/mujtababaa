import * as THREE from 'three';

// Weiches rundes Partikel-Sprite (radialer Gradient), geteilt von allen
// PointsMaterial-Effekten — ersetzt die harten Standard-Quadrate.
let _tex = null;

export function softSprite() {
  if (_tex) return _tex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.15)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  _tex = new THREE.CanvasTexture(canvas);
  _tex.colorSpace = THREE.SRGBColorSpace;
  return _tex;
}
