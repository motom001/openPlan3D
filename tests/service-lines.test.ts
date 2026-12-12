import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import * as THREE from 'three';
import type { ServiceLine } from '$lib/models/types';
import { activeFloor, addServiceLine, loadProject, removeServiceLine, serviceLineLayers, updateServiceLine } from '$lib/stores/project';
import { readProject } from '$lib/utils/projectValidation';
import {
  defaultServiceLineHeight, hiddenServiceLineLayers, hitTestServiceLine, serviceLineDashed, serviceLineDiameter,
  serviceLineLength, serviceLinePointAt, toggleMark,
} from '$lib/utils/serviceLines';
import { buildServiceLineGroup, disposeServiceLineGroup } from '$lib/utils/serviceLines3d';
import { roomProject } from './fixtures/project';

vi.mock('$lib/stores/versionHistory', () => ({ saveSnapshot: vi.fn() }));

const line = (over: Partial<ServiceLine> = {}): ServiceLine => ({
  id: 'l1', kind: 'water', height: 30, run: 'wall',
  points: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 400 }], ...over,
});

describe('service line helpers', () => {
  it('measures the whole run and picks a sensible height for where it runs', () => {
    expect(serviceLineLength(line().points)).toBe(700);
    expect(defaultServiceLineHeight('floor')).toBeLessThan(0);
    expect(defaultServiceLineHeight('ceiling', 250)).toBe(245);
    expect(defaultServiceLineHeight('wall')).toBe(30);
  });

  it('dashes lines hidden in floor, ceiling or ground and uses a default diameter per kind', () => {
    expect(serviceLineDashed({ run: 'floor' })).toBe(true);
    expect(serviceLineDashed({ run: 'wall' })).toBe(false);
    expect(serviceLineDiameter({ kind: 'network' })).toBeLessThan(serviceLineDiameter({ kind: 'conduit' }));
    expect(serviceLineDiameter({ kind: 'phone' })).toBeLessThan(serviceLineDiameter({ kind: 'network' }));
    expect(serviceLineDiameter({ kind: 'water', diameter: 5 })).toBe(5);
  });

  it('only finds lines whose layer is switched on', () => {
    const layers = hiddenServiceLineLayers();
    expect(Object.values(layers).every(shown => !shown)).toBe(true);
    expect(hitTestServiceLine({ x: 150, y: 3 }, [line()], layers, 1)).toBeNull();
    expect(hitTestServiceLine({ x: 150, y: 3 }, [line()], { ...layers, water: true }, 1)).toBe('l1');
    expect(hitTestServiceLine({ x: 150, y: 30 }, [line()], { ...layers, water: true }, 1)).toBeNull();
    expect(serviceLinePointAt({ x: 302, y: 1 }, line(), 1)).toBe(1);
  });

  it('toggles point marks and keeps them sorted', () => {
    expect(toggleMark([2], 0)).toEqual([0, 2]);
    expect(toggleMark([0, 2], 2)).toEqual([0]);
    expect(toggleMark(undefined, 1)).toEqual([1]);
  });
});

describe('service lines in project files', () => {
  it('reads valid lines and leaves floors without lines alone', () => {
    const project = roomProject();
    expect(readProject(structuredClone(project)).floors[0].serviceLines).toBeUndefined();
    project.floors[0].serviceLines = [line({ junctions: [1], breaks: [2], content: '3x1.5 mm²', connection: 'circuit-1>light-1' }), line({ id: 'waste-1', kind: 'water', medium: 'waste' })];
    expect(readProject(structuredClone(project)).floors[0].serviceLines).toEqual(project.floors[0].serviceLines);
  });

  it.each([
    ['an unknown kind', { kind: 'steam' }, 'kind'],
    ['a single point', { points: [{ x: 0, y: 0 }] }, 'points'],
    ['a junction past the last point', { junctions: [3] }, 'junctions[0]'],
    ['an unknown run', { run: 'roof' }, 'run'],
    ['an unknown medium', { kind: 'water', medium: 'steam' }, 'medium'],
    ['a connection that is no text', { connection: 7 }, 'connection'],
    ['suggested that is no yes or no', { suggested: 'yes' }, 'suggested'],
  ])('rejects %s', (_, over, path) => {
    const project = roomProject();
    project.floors[0].serviceLines = [line(over as Partial<ServiceLine>)];
    expect(() => readProject(structuredClone(project))).toThrow(`serviceLines[0].${path}`);
  });
});

describe('service line editing', () => {
  beforeEach(() => {
    loadProject(roomProject());
    serviceLineLayers.set(hiddenServiceLineLayers());
  });

  it('adds a line, shows its layer, updates and removes it', () => {
    const id = addServiceLine({ kind: 'gas', height: 30, run: 'wall', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] });
    expect(get(serviceLineLayers).gas).toBe(true);
    expect(get(activeFloor)!.serviceLines).toHaveLength(1);
    updateServiceLine(id, { junctions: [1], content: '' });
    const stored = get(activeFloor)!.serviceLines![0];
    expect(stored.junctions).toEqual([1]);
    expect('content' in stored).toBe(false);
    updateServiceLine(id, { junctions: [] });
    expect('junctions' in get(activeFloor)!.serviceLines![0]).toBe(false);
    updateServiceLine(id, { connection: 'circuit-1>light-1' });
    expect(get(activeFloor)!.serviceLines![0].connection).toBe('circuit-1>light-1');
    updateServiceLine(id, { connection: undefined });
    expect('connection' in get(activeFloor)!.serviceLines![0]).toBe(false);
    updateServiceLine(id, { suggested: true });
    expect(get(activeFloor)!.serviceLines![0].suggested).toBe(true);
    updateServiceLine(id, { suggested: undefined });
    expect('suggested' in get(activeFloor)!.serviceLines![0]).toBe(false);
    removeServiceLine(id);
    expect(get(activeFloor)!.serviceLines).toBeUndefined();
  });
});

describe('service lines in 3D', () => {
  it('builds tubes, joints and junction boxes only for visible kinds', () => {
    const hidden = buildServiceLineGroup([line({ junctions: [0] })], hiddenServiceLineLayers());
    expect(hidden.children).toHaveLength(0);
    const group = buildServiceLineGroup([line({ junctions: [0] })], { ...hiddenServiceLineLayers(), water: true });
    // 2 tubes + 1 joint + 1 box, each drawn solid and as a faint copy through walls.
    expect(group.children).toHaveLength(8);
    const tube = group.children[0] as THREE.Mesh;
    expect(tube.position.toArray()).toEqual([150, 30, 0]);
    expect(group.children.some(child => (child as THREE.Mesh).renderOrder === 10)).toBe(true);
    disposeServiceLineGroup(group);
    expect(group.children).toHaveLength(0);
  });
});
