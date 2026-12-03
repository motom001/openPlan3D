import { describe, expect, it } from 'vitest';
import Drawing from 'dxf-writer';
import type { Floor, ServiceLine } from '$lib/models/types';
import { hasPlanExportContent } from '$lib/utils/planExportContent';
import { visiblePlanFloor, type PlanExportVisibility } from '$lib/utils/exportVisibility';
import { hiddenServiceLineLayers } from '$lib/utils/serviceLines';
import { extendBoundsForServiceLines, serviceLinesDxf, serviceLinesSvg } from '$lib/utils/serviceLineExport';

const line = (id: string, kind: ServiceLine['kind'], run: ServiceLine['run'], extra: Partial<ServiceLine> = {}): ServiceLine =>
  ({ id, kind, run, height: 30, points: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }], ...extra });
const floor = (lines: ServiceLine[]): Floor => ({ id: 'f', name: 'f', level: 0, walls: [], rooms: [], doors: [], windows: [],
  furniture: [], stairs: [], columns: [], serviceLines: lines } as unknown as Floor);
const layers = { walls: true, doors: true, windows: true, furniture: true, stairs: true, columns: true, entourage: true,
  measurements: true, annotations: true, textAnnotations: true, roomLabels: true, wallDimensions: true, roomDimensions: false };

describe('service lines in the plan exports (#83)', () => {
  const water = line('w', 'water', 'wall', { junctions: [1] }), power = line('e', 'electrical', 'floor', { breaks: [2] });

  it('exports only the kinds switched on in the Layers menu', () => {
    const shown: PlanExportVisibility = { ...layers, serviceLines: { ...hiddenServiceLineLayers(), water: true } };
    expect(visiblePlanFloor(floor([water, power]), shown).serviceLines?.map(l => l.id)).toEqual(['w']);
    expect(visiblePlanFloor(floor([water, power]), layers).serviceLines).toEqual([]);
  });

  it('counts a line as something to export, and widens the frame for it', () => {
    expect(hasPlanExportContent(floor([water]))).toBe(true);
    expect(hasPlanExportContent(floor([{ ...water, points: [{ x: 0, y: 0 }] }]))).toBe(false);
    const bounds = { minX: 50, minY: 50, maxX: 60, maxY: 60 };
    extendBoundsForServiceLines(floor([water]), bounds);
    expect(bounds).toEqual({ minX: -6, minY: -6, maxX: 206, maxY: 106 });
  });

  it('draws SVG paths in the colour of each kind, dashed where hidden in the floor', () => {
    const svg = serviceLinesSvg(floor([water, power]), 0, 0, 80);
    expect(svg).toContain('stroke="#2563eb"');
    expect(svg).toContain('stroke="#dc2626"');
    expect(svg).toMatch(/stroke="#dc2626"[^>]*stroke-dasharray="8,5"/);
    expect(svg).toContain('<rect'); // junction box
    expect(serviceLinesSvg(floor([]), 0, 0, 80)).toBe('');
  });

  it('puts each kind on a DXF layer of its own', () => {
    const d = new Drawing();
    serviceLinesDxf(d, floor([water, power]));
    const dxf = d.toDxfString();
    expect(dxf).toContain('SERVICE_WATER');
    expect(dxf).toContain('SERVICE_ELECTRICAL_HIDDEN');
  });
});
