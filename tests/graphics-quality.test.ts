import { expect, it } from 'vitest';
import * as THREE from 'three';
import { applyGraphicsProfile, automaticLevel, graphicsProfile } from '$lib/utils/graphicsQuality';
import { placeSunShadow, shadowFocus } from '$lib/utils/sunShadowFocus';

// #350: a graphics quality per device; Automatic picks it from the GPU.
it('picks Low for software rendering, Medium for phone GPUs and High for desktop GPUs', () => {
  expect(automaticLevel('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe('low');
  expect(automaticLevel('Mali-G78')).toBe('medium');
  expect(automaticLevel('Apple GPU')).toBe('medium');
  expect(automaticLevel('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0)')).toBe('high');
  expect(graphicsProfile(undefined, 'Mali-G78').level).toBe('medium');
  expect(graphicsProfile('low', 'NVIDIA GeForce RTX 4070').level).toBe('low');
});

it('sets pixel ratio, shadow filtering and the close-up shadow map', () => {
  const renderer = { pixelRatio: 0, setPixelRatio(r: number) { this.pixelRatio = r; }, shadowMap: { type: THREE.PCFSoftShadowMap, needsUpdate: false } };
  applyGraphicsProfile(renderer as unknown as THREE.WebGLRenderer, graphicsProfile('low', ''), 3);
  expect(renderer.pixelRatio).toBe(1);
  expect(renderer.shadowMap.type).toBe(THREE.PCFShadowMap);
  const sun = new THREE.DirectionalLight(), plot = { center: { x: 0, y: 0, z: 0 }, radius: 3000 };
  placeSunShadow(sun, plot, 0, 45, shadowFocus(new THREE.Vector3(300, 300, 300), new THREE.Vector3(), plot));
  expect(sun.shadow.mapSize.width).toBe(1024);
  applyGraphicsProfile(renderer as unknown as THREE.WebGLRenderer, graphicsProfile('high', ''), 3);
  expect(renderer.pixelRatio).toBe(2);
  expect(renderer.shadowMap.type).toBe(THREE.PCFSoftShadowMap);
  applyGraphicsProfile(renderer as unknown as THREE.WebGLRenderer, graphicsProfile('medium', ''), 1);
});
