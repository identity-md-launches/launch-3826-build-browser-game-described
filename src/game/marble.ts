// The player's marble: swirled glass with a lit core, a halo, its own light,
// and a roll that follows the distance it covers.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import { glowTexture, marbleTexture } from './textures';
import { MARBLE } from './obstacles';

export interface Marble {
  group: THREE.Group;
  ball: THREE.Mesh;
  light: THREE.PointLight;
  /** Roll by `distance` about `axis` (world space), and spin a little about the drain. */
  roll(axis: THREE.Vector3, distance: number): void;
  /** Brightness of the core and halo, 1 normal. */
  setGlow(amount: number, color: THREE.Color): void;
}

export function buildMarble(kit: Kit): Marble {
  const group = new THREE.Group();
  const swirl = marbleTexture(kit);
  const material = new THREE.MeshPhysicalMaterial({
    map: swirl,
    emissiveMap: swirl,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.9,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(MARBLE, 40, 28), material);
  ball.castShadow = true;
  group.add(ball);

  const haloMaterial = new THREE.SpriteMaterial({ map: glowTexture(kit), color: 0x8ff6ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const halo = new THREE.Sprite(haloMaterial);
  halo.scale.setScalar(2.2);
  group.add(halo);

  const light = new THREE.PointLight(0x9ff8ff, 8, 12, 1.6);
  group.add(light);

  const q = new THREE.Quaternion();
  return {
    group,
    ball,
    light,
    roll(axis, distance) {
      q.setFromAxisAngle(axis, distance / MARBLE);
      ball.quaternion.premultiply(q);
    },
    setGlow(amount, color) {
      material.emissiveIntensity = 0.5 + amount * 0.6;
      haloMaterial.color.copy(color);
      haloMaterial.opacity = Math.min(1, 0.3 + amount * 0.3);
      light.color.copy(color);
      light.intensity = 4 + amount * 5;
    },
  };
}
