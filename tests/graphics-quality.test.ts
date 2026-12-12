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
  // three.js r182 dropped PCFSoftShadowMap (it falls back to plain PCF with a warning): the blur radius softens.
  expect(renderer.shadowMap.type).toBe(THREE.PCFShadowMap);
  applyGraphicsProfile(renderer as unknown as THREE.WebGLRenderer, graphicsProfile('medium', ''), 1);
});

it('gives the whole plot a finer shadow and blurs its edges on Medium and High', () => {
  const renderer = { pixelRatio: 0, setPixelRatio(r: number) { this.pixelRatio = r; }, shadowMap: { type: THREE.PCFShadowMap, needsUpdate: false } };
  const plot = { center: { x: 0, y: 0, z: 0 }, radius: 1500 }, far = new THREE.Vector3(5000, 5000, 5000);
  const overview = (level: 'low' | 'medium' | 'high') => {
    applyGraphicsProfile(renderer as unknown as THREE.WebGLRenderer, graphicsProfile(level, ''), 1);
    const sun = new THREE.DirectionalLight();
    placeSunShadow(sun, plot, 0, 45, shadowFocus(far, new THREE.Vector3(), plot));
    return [sun.shadow.mapSize.width, sun.shadow.radius];
  };
  expect(overview('low')).toEqual([1024, 1]);
  expect(overview('medium')).toEqual([2048, 2.5]);
  expect(overview('high')).toEqual([4096, 3.5]);
  applyGraphicsProfile(renderer as unknown as THREE.WebGLRenderer, graphicsProfile('medium', ''), 1);
});
