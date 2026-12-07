import * as THREE from 'three';

// Global uniforms shared (by reference) across every custom material.
export const G = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.22, 0.125, 1).normalize() },
  uSunColor: { value: new THREE.Color(0.35, 0.45, 0.7) },
  uSunInt: { value: 0.35 },
  uAmbSky: { value: new THREE.Color(0.05, 0.07, 0.11) },
  uAmbGround: { value: new THREE.Color(0.03, 0.035, 0.045) },
  uFogColor: { value: new THREE.Color(0.012, 0.016, 0.026) },
  uFogDensity: { value: 0.0012 },
  uThermal: { value: 0 },
  uHeatClock: { value: 0 },
  uFrostAll: { value: 0 },
  uKeyPos: { value: new THREE.Vector3(0, 8, -300) },
  uKeyColor: { value: new THREE.Color(0, 0, 0) },
  uAtmos: { value: 0 },
  uStars: { value: 1 },
  uSunCore: { value: 1 },
  uSunGlare: { value: 0 },
  uAurora: { value: 0 },
  uCrackFront: { value: -1 },
  uCrackOrigin: { value: new THREE.Vector2(30, 400) },
  uMelt: { value: 0 },
  uShadow: { value: 0 },
  uWarm: { value: 1 }, // battery warmth multiplier
};

export const SUN_DIR = G.uSunDir.value;
