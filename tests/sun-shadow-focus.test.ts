import { expect, it } from 'vitest';
import * as THREE from 'three';
import { FOCUS_MAP, MIN_FOCUS, followSunShadow, placeSunShadow, shadowFocus } from '$lib/utils/sunShadowFocus';

// #349: close up, the sun's shadow map covers only the area around the view, so edges stay sharp.
const plot = { center: { x: 0, y: 150, z: 0 }, radius: 3000 };

it('focuses the shadow on what a close camera looks at, under a centimetre per shadow pixel', () => {
  const focus = shadowFocus(new THREE.Vector3(300, 400, 300), new THREE.Vector3(120, 0, 80), plot)!;
  expect(focus.radius).toBeGreaterThanOrEqual(MIN_FOCUS);
  expect(focus.radius * 2 / FOCUS_MAP).toBeLessThan(1);
  expect(Math.abs(focus.center.x - 120)).toBeLessThan(1); expect(focus.center.y).toBe(150);
});

it('covers the whole plot again from far away', () => {
  expect(shadowFocus(new THREE.Vector3(0, 4000, 4000), new THREE.Vector3(0, 0, 0), plot)).toBeNull();
});

it('moves in whole shadow pixels and size steps, so a small camera move changes nothing', () => {
  const a = shadowFocus(new THREE.Vector3(300, 400, 300), new THREE.Vector3(120, 0, 80), plot);
  const b = shadowFocus(new THREE.Vector3(301, 402, 300), new THREE.Vector3(120.1, 0, 80.1), plot);
  expect(b).toEqual(a);
});

it('keeps the sun as far up-sun as for the whole plot and re-places only on change', () => {
  const sun = new THREE.DirectionalLight();
  const focus = shadowFocus(new THREE.Vector3(300, 400, 300), new THREE.Vector3(0, 0, 0), plot);
  placeSunShadow(sun, plot, 180, 45, focus);
  expect(sun.position.distanceTo(sun.target.position)).toBeCloseTo(plot.radius * 2 + 500);
  expect(sun.shadow.camera.right).toBe(focus!.radius);
  expect(sun.shadow.mapSize.width).toBe(FOCUS_MAP);
  followSunShadow(sun, plot, 180, 45, new THREE.Vector3(0, 4000, 4000), new THREE.Vector3());
  expect(sun.shadow.camera.right).toBe(plot.radius);
  const map = { dispose: () => {} } as THREE.WebGLRenderTarget; sun.shadow.map = map;
  followSunShadow(sun, plot, 180, 45, new THREE.Vector3(0, 4000, 4000), new THREE.Vector3());
  expect(sun.shadow.map).toBe(map);
});
