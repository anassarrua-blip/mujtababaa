import * as THREE from 'three';

// First-Person-Zauberstab mit leuchtender Kugel, Schwung- und Rückstoß-Animation.
export class Staff {
  constructor(camera) {
    this.camera = camera;
    this.group = new THREE.Group();

    const wood = new THREE.MeshStandardMaterial({ color: '#4a3423', flatShading: true, roughness: 0.9 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.78, 6), wood);
    shaft.rotation.x = Math.PI / 2;
    shaft.rotation.z = 0.06;
    shaft.position.z = -0.22;
    this.group.add(shaft);

    // Verzierungsring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.042, 0.01, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#c8a44e', metalness: 0.7, roughness: 0.35, flatShading: true })
    );
    ring.position.set(0.014, 0.0, -0.4);
    this.group.add(ring);

    // Klauen um die Kugel
    const clawMat = new THREE.MeshStandardMaterial({ color: '#3a2a1c', flatShading: true, roughness: 0.8 });
    for (let i = 0; i < 3; i++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.12, 5), clawMat);
      const a = (i / 3) * Math.PI * 2;
      claw.position.set(Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.49);
      claw.rotation.x = Math.PI / 2;
      claw.rotation.z = -a + Math.PI;
      this.group.add(claw);
    }

    this.orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.048, 1),
      new THREE.MeshStandardMaterial({ color: '#ff9350', emissive: '#ff8030', emissiveIntensity: 2.2, flatShading: true })
    );
    this.orb.position.set(0, 0, -0.55);
    this.group.add(this.orb);

    this.orbLight = new THREE.PointLight('#ff8030', 0.8, 4);
    this.orbLight.position.copy(this.orb.position);
    this.group.add(this.orbLight);

    this.group.position.set(0.3, -0.25, -0.6);
    this.group.rotation.set(-0.1, -0.22, 0.1);

    this.basePos = this.group.position.clone();
    this.recoil = 0;
    this.castAnim = 0;
    this._time = 0;

    camera.add(this.group);
  }

  setColor(hex, lightHex) {
    this.orb.material.color.set(hex);
    this.orb.material.emissive.set(lightHex || hex);
    this.orbLight.color.set(lightHex || hex);
  }

  triggerCast() {
    this.recoil = 1;
  }

  update(dt, moveSpeed) {
    this._time += dt;
    this.recoil = Math.max(0, this.recoil - dt * 5);

    // Schaukeln beim Gehen + ruhiges Atmen
    const swayX = Math.sin(this._time * 7.5) * 0.008 * Math.min(1, moveSpeed / 6);
    const swayY = Math.cos(this._time * 15) * 0.006 * Math.min(1, moveSpeed / 6) + Math.sin(this._time * 1.4) * 0.004;

    this.group.position.set(
      this.basePos.x + swayX,
      this.basePos.y + swayY - this.recoil * 0.05,
      this.basePos.z + this.recoil * 0.16
    );
    this.group.rotation.x = -0.12 + this.recoil * 0.3;

    this.orb.rotation.y += dt * 1.6;
    const pulse = 1 + Math.sin(this._time * 5) * 0.08;
    this.orb.scale.setScalar(pulse);
    this.orbLight.intensity = 0.7 + Math.sin(this._time * 5) * 0.15 + this.recoil * 3;
  }
}
