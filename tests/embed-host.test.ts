import { readHostCatalog } from '../src/lib/services/hostCatalog';
import { describe, expect, it } from 'vitest';
import { addNorth, addOutlines, allowedOrigins, EMBED_PROTOCOL, plainProject, projectFromHost, readHostMessage, readOutlines, readProjectId, hostExtras } from '../src/lib/services/embedHost';
import { isEmbedded } from '../src/lib/services/embedMode';
import { createDefaultProject } from '../src/lib/stores/project';

describe('embed mode', () => {
  it('is on only with ?embed=1', () => {
    expect(isEmbedded(new URL('https://example.test/editor?embed=1'))).toBe(true);
    expect(isEmbedded(new URL('https://example.test/editor?embed=0'))).toBe(false);
    expect(isEmbedded(new URL('https://example.test/editor'))).toBe(false);
  });

  it('takes messages from its own origin and from configured ones only', () => {
    expect(allowedOrigins('https://home.test', undefined)).toEqual(['https://home.test']);
    expect(allowedOrigins('https://home.test', ' https://a.test, javascript:alert(1), http://b.test:8080 '))
      .toEqual(['https://home.test', 'https://a.test', 'http://b.test:8080']);
  });

  it('reads only load messages of its protocol version', () => {
    const project = plainProject(createDefaultProject('Plan'));
    expect(readHostMessage({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load', project })).not.toBeNull();
    expect(readHostMessage({ type: 'openplan3d', version: 2, kind: 'load', project })).toBeNull();
    expect(readHostMessage({ type: 'other', version: EMBED_PROTOCOL, kind: 'load', project })).toBeNull();
    expect(readHostMessage({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load' })).toBeNull();
    expect(readHostMessage('load')).toBeNull();
  });

  it('opens a project the host sends, under the host name', () => {
    const sent = plainProject(createDefaultProject('Old name'));
    const opened = projectFromHost({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load', project: sent, name: 'Musterhaus' });
    expect(opened.name).toBe('Musterhaus');
    expect(opened.id).toBe((sent as { id: string }).id);
  });

  it('keeps the plan under the id the host chooses, so its version history stays', () => {
    const sent = plainProject(createDefaultProject('Plan'));
    const opened = projectFromHost({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load', project: sent, id: 'domusvox-house' });
    expect(opened.id).toBe('domusvox-house');
    expect(readProjectId('a b')).toBeUndefined();
    expect(readProjectId('x'.repeat(65))).toBeUndefined();
    expect(readProjectId(42)).toBeUndefined();
  });

  it('tells the host each room with its outline and furniture with its real size (#19)', async () => {
    const { roomProject } = await import('./fixtures/project');
    const project = roomProject();
    const floor = project.floors[0];
    floor.rooms.push({ id: 'r', name: 'Kitchen', walls: floor.walls.map(w => w.id), floorTexture: '', area: 0 });
    project.floors[0].furniture.push({ id: 'sofa-1', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 2, y: 1, z: 1 } } as never);
    const extras = hostExtras(project);
    expect(extras.rooms.length).toBeGreaterThan(0);
    for (const room of extras.rooms) expect(room.outline.length).toBeGreaterThanOrEqual(3);
    const sofa = extras.furniture.find(f => f.id === 'sofa-1');
    expect(sofa?.width).toBeGreaterThan(100); // the catalog's width, doubled by its scale
  });

  it('refuses a plan in neither format', () => {
    expect(() => projectFromHost({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load', roomPlan: { hello: 1 } })).toThrow();
  });

  it('draws outlines such as the lot as dimension lines on the ground floor', () => {
    const project = createDefaultProject('Plan');
    addOutlines(project, [
      { label: 'Lot', points: [[-5, -5], [20, -5], [20, 15], [-5, 15]] },
      { points: [[0, 0], [1, 1]] },
      'nonsense',
    ]);
    const floor = project.floors[0];
    expect(floor.annotations).toHaveLength(4);
    expect(floor.annotations[0]).toMatchObject({ x1: -500, y1: -500, x2: 2000, y2: -500, offset: 0 });
    expect(floor.textAnnotations.map(t => t.text)).toEqual(['Lot']);
    expect(readOutlines([{ points: [[0, 0], [1, Number.NaN], [2, 0], [0, 2]] }])[0].points).toHaveLength(3);
  });
});

describe('host catalog', () => {
  const base = 'https://home.example/plan/editor?embed=1';
  const origins = ['https://home.example'];
  const good = { id: 'furniture_home:wardrobe', name: 'Wardrobe', category: 'Storage', width: 100, depth: 58, height: 236,
    model: '/packages/furniture_home/1.0.0/models/wardrobe-closed.glb', sha256: 'a'.repeat(64), license: 'CC0-1.0' };

  it('takes complete entries and resolves relative models against the editor page', () => {
    const catalog = readHostCatalog([good], base, origins, 'From packages');
    expect(catalog.title).toBe('From packages');
    expect(catalog.items).toHaveLength(1);
    expect(catalog.items[0].model).toBe('https://home.example/packages/furniture_home/1.0.0/models/wardrobe-closed.glb');
  });

  it('leaves out models on other origins, broken digests, missing sizes and repeated ids', () => {
    const catalog = readHostCatalog([
      { ...good, id: 'a', model: 'https://elsewhere.example/x.glb' },
      { ...good, id: 'b', sha256: 'nope' },
      { ...good, id: 'c', width: 0 },
      { ...good, id: 'd', model: '/x.obj' },
      { ...good, id: 'e', model: 'javascript:alert(1)' },
      good, good,
    ], base, origins);
    expect(catalog.items.map(item => item.id)).toEqual([good.id]);
  });

  it('ignores a catalog that is not a list, and keeps load messages valid with it', () => {
    expect(readHostCatalog({ items: [good] }, base, origins).items).toEqual([]);
    expect(readHostMessage({ type: 'openplan3d', version: 1, kind: 'load', project: {}, catalog: [good] })).not.toBeNull();
  });

  it('takes blob: models the host made on its own origin, and no others (DomusVox #200)', () => {
    const catalog = readHostCatalog([
      { ...good, id: 'own', model: 'blob:https://home.example/0b6a3c1e-5f1d-4c39-9a51-2b7c1f0a9e11' },
      { ...good, id: 'foreign', model: 'blob:https://elsewhere.example/0b6a3c1e-5f1d-4c39-9a51-2b7c1f0a9e11' },
    ], base, origins);
    expect(catalog.items.map(item => item.id)).toEqual(['own']);
  });

  it('drops source links that are not web addresses', () => {
    expect(readHostCatalog([{ ...good, sourceUrl: 'javascript:alert(1)' }], base, origins).items[0].sourceUrl).toBeUndefined();
  });
});

describe('colour slots from the host catalog', () => {
  const base = 'https://home.example/plan/editor?embed=1';
  const entry = { id: 'w', name: 'Wardrobe', width: 100, depth: 58, height: 236, model: '/w.glb', sha256: 'b'.repeat(64) };

  it('keeps named slots with valid colours and drops the rest', () => {
    const [item] = readHostCatalog([{ ...entry, colors: [
      { slot: 'body', name: 'Body', options: [{ name: 'White', color: '#f2f1ed' }, { name: 'Bad', color: 'red' }] },
      { slot: 'Front!', name: 'Fronts', options: [{ name: 'Oak', color: '#c8a57a' }] },
      { slot: 'front', name: 'Fronts', options: [] },
    ] }], base, ['https://home.example']).items;
    expect(item.colorSlots).toEqual([{ slot: 'body', name: 'Body', options: [{ name: 'White', color: '#f2f1ed' }] }]);
  });

  it('keeps where north is, the way the host says, and drops the old text arrow (#80)', () => {
    const project = createDefaultProject('Plan');
    project.floors[0].textAnnotations = [{ id: 'north-arrow', x: 0, y: 0, text: '↑ N', fontSize: 32, color: '#dc2626' }] as any;
    addNorth(project, -20);
    addNorth(project, 'up');
    expect(project.north).toEqual({ angle: 340 });
    expect(project.floors[0].textAnnotations).toEqual([]);
  });
});
