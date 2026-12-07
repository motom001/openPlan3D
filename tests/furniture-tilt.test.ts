import { describe, expect, it } from 'vitest';
import { furnitureTilt, standFurnitureObject, tiltPlacement, tiltedPlanDepth } from '$lib/utils/furnitureTilt';
import { readProject } from '$lib/utils/projectValidation';
import { PROPERTY_RULES as PASTE_KINDS } from '$lib/utils/pasteProperties';

describe('tilt for objects (#79)', () => {
  it('reads only tilts from 0 to 90 degrees', () => {
    expect(furnitureTilt({})).toBe(0);
    expect(furnitureTilt({ tilt: 30 })).toBe(30);
    expect(furnitureTilt({ tilt: -5 })).toBe(0);
    expect(furnitureTilt({ tilt: 120 })).toBe(90);
    expect(furnitureTilt({ tilt: NaN })).toBe(0);
  });

  it('a tilted module covers its real depth on the plan, kept at its front edge', () => {
    expect(tiltedPlanDepth(100, 4, 0)).toEqual({ depth: 100, centre: 0 });
    const t = tiltedPlanDepth(100, 4, 30);
    expect(t.depth).toBeCloseTo(100 * Math.cos(Math.PI / 6) + 4 * Math.sin(Math.PI / 6));
    // Its back edge is pulled in; its front edge stays at +50 (plus the module's thickness leaning forward).
    expect(t.centre - t.depth / 2).toBeCloseTo(50 - 100 * Math.cos(Math.PI / 6));
    expect(t.centre + t.depth / 2).toBeCloseTo(50 + 4 * Math.sin(Math.PI / 6));
    const upright = tiltedPlanDepth(100, 4, 90);
    expect(upright.depth).toBeCloseTo(4);
  });

  it('keeps the lower front edge in place in 3D, whatever the plan turn', () => {
    for (const yaw of [0, 0.7, -2]) {
      const a = Math.PI / 5, d = 120;
      const { rotationX, offset } = tiltPlacement(36, d, yaw);
      expect(rotationX).toBeCloseTo(a);
      // Front-bottom edge, model-local (0, 0, d/2): turned about x by a, then about y by yaw, then offset.
      const y = -d / 2 * Math.sin(a) + offset.y, zl = d / 2 * Math.cos(a);
      const x = zl * Math.sin(yaw) + offset.x, z = zl * Math.cos(yaw) + offset.z;
      expect(y).toBeCloseTo(0);
      expect(x).toBeCloseTo(d / 2 * Math.sin(yaw));
      expect(z).toBeCloseTo(d / 2 * Math.cos(yaw));
    }
  });

  it('stands an object with the plan turn applied after the tilt', () => {
    const object = { position: { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } }, rotation: { order: 'XYZ', x: 0, y: 0, z: 0 } };
    standFurnitureObject(object, { position: { x: 10, y: 20 }, rotation: 90 }, 5, 100);
    expect(object.position).toMatchObject({ x: 10, y: 5, z: 20 });
    expect(object.rotation).toMatchObject({ order: 'YXZ', x: 0, y: -Math.PI / 2 });
    standFurnitureObject(object, { position: { x: 10, y: 20 }, rotation: 0, tilt: 90 }, 5, 100);
    expect(object.position.y).toBeCloseTo(55);
    expect(object.position.z).toBeCloseTo(70);
  });

  it('is saved and checked in the project file, and pasted with the other looks', () => {
    const project = (tilt: number) => ({ id: 'p', name: 'P', version: 1, floors: [{ id: 'f', name: 'F', level: 0, walls: [], doors: [], windows: [], rooms: [], stairs: [], columns: [],
      furniture: [{ id: 'm', catalogId: 'sofa', position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, tilt }] }] });
    expect(readProject(project(25)).floors[0].furniture[0].tilt).toBe(25);
    expect(() => readProject(project(95))).toThrow();
    expect((PASTE_KINDS.furniture.copied as readonly string[])).toContain('tilt');
  });
});

describe('tilt in the handoff format (#79)', () => {
  it('goes out and comes back with the object', async () => {
    const { readFileSync } = await import('node:fs');
    const { validateRoomPlan } = await import('$lib/utils/roomplanValidation');
    const { projectToPreparedRoomPlan } = await import('$lib/utils/interchange');
    const { projectFromHost } = await import('$lib/services/embedHost');
    const data = JSON.parse(readFileSync(new URL('./fixtures/handoff-roomplan.json', import.meta.url), 'utf8'));
    data.objects[0].tilt = 35;
    validateRoomPlan(data);
    const project = projectFromHost({ type: 'openplan3d', version: 1, kind: 'load', roomPlan: data });
    expect(project.floors[0].furniture[0].tilt).toBe(35);
    const back = projectToPreparedRoomPlan(project) as { objects: { tilt?: number }[] };
    expect(back.objects[0].tilt).toBe(35);
    data.objects[0].tilt = 120;
    expect(() => validateRoomPlan(data)).toThrow(/tilt/);
  });
});

describe('a piece\'s name in the handoff format (#234)', () => {
  it('goes out and comes back with the object', async () => {
    const { readFileSync } = await import('node:fs');
    const { validateRoomPlan } = await import('$lib/utils/roomplanValidation');
    const { projectToPreparedRoomPlan } = await import('$lib/utils/interchange');
    const { projectFromHost } = await import('$lib/services/embedHost');
    const data = JSON.parse(readFileSync(new URL('./fixtures/handoff-roomplan.json', import.meta.url), 'utf8'));
    data.objects[0].name = '  Verteiler Flur ';
    validateRoomPlan(data);
    const project = projectFromHost({ type: 'openplan3d', version: 1, kind: 'load', roomPlan: data });
    expect(project.floors[0].furniture[0].name).toBe('Verteiler Flur');
    const back = projectToPreparedRoomPlan(project) as { objects: { name?: string }[] };
    expect(back.objects[0].name).toBe('Verteiler Flur');
    expect(readProject(project).floors[0].furniture[0].name).toBe('Verteiler Flur');
    data.objects[0].name = 7;
    expect(() => validateRoomPlan(data)).toThrow(/name/);
  });
});
