import { readHostCatalog } from '../src/lib/services/hostCatalog';
import { describe, expect, it } from 'vitest';
import { addNorth, addOutlines, EMBED_PROTOCOL, plainProject, readOutlines, hostExtras, v1Load, readForkNames, hostExtrasOf } from '../src/lib/services/embedHost';
import { readHostMessage } from '../src/lib/embed/messages';
import { createDefaultProject } from '../src/lib/stores/project';

describe('embed mode', () => {
  it("reads the fork's x-domusvox- names as the plain ones, and the plain ones still (fork, docs/embedding.md)", () => {
    const envelope = { type: 'openplan3d', version: EMBED_PROTOCOL };
    for (const kind of ['states', 'marks', 'overlay', 'view', 'links', 'show']) {
      expect(readForkNames({ ...envelope, kind: `x-domusvox-${kind}`, id: 'a' })).toEqual({ ...envelope, kind, id: 'a' });
    }
    const plain = { ...envelope, kind: 'states', openings: {} };
    expect(readForkNames(plain)).toBe(plain);
    // Another fork's kind, or one of ours the host does not send, stays an x- kind: v1 drops it unanswered.
    const other = { ...envelope, kind: 'x-domusvox-tapped' };
    expect(readForkNames(other)).toBe(other);
    expect(readForkNames({ ...envelope, kind: 'x-acme-states' })).toEqual({ ...envelope, kind: 'x-acme-states' });
    const load = { ...envelope, kind: 'load', plan: {}, 'x-domusvox-look': { accent: '#123456' }, 'x-domusvox-start': 'templates',
      'x-domusvox-north': 12, 'x-domusvox-catalogTitle': 'Pakete', 'x-acme-look': 1, look: { accent: '#000000' }, words: { a: 'b' } };
    expect(readForkNames(load)).toEqual({ ...envelope, kind: 'load', plan: {}, look: { accent: '#123456' }, start: 'templates',
      north: 12, catalogTitle: 'Pakete', 'x-acme-look': 1, words: { a: 'b' } });
    const v1 = { ...envelope, kind: 'load', project: {} };
    expect(readForkNames(v1)).toBe(v1);
    expect(readForkNames('load')).toBe('load');
  });

  it('reports room outlines and furniture sizes under x-domusvox- names', () => {
    const extras = hostExtrasOf(plainProject(createDefaultProject('Plan')) as Record<string, unknown>);
    expect(Object.keys(extras).sort()).toEqual(['x-domusvox-furniture', 'x-domusvox-rooms']);
  });

  it('reads the older spelling of load as Embed v1 (fork, docs/embedding.md)', () => {
    const project = plainProject(createDefaultProject('Plan'));
    const old = { type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load', roomPlan: { story: 0 }, language: 'de', theme: 'dark', wallMeasure: 'edge', look: { accent: '#123456' } };
    expect(v1Load(old)).toEqual({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load', plan: { story: 0 }, settings: { language: 'de', theme: 'dark', wallMeasure: 'edge' }, look: { accent: '#123456' } });
    const message = readHostMessage(v1Load(old));
    expect(message.kind === 'load' && message.load).toMatchObject({ plan: { story: 0 }, settings: { language: 'de', theme: 'dark', wallMeasure: 'edge' } });
    // v1's own fields win, and a message in v1's spelling stays as it is.
    expect(v1Load({ ...old, settings: { language: 'fr' } })).toMatchObject({ settings: { language: 'fr', theme: 'dark' } });
    const v1 = { type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load', project };
    expect(v1Load(v1)).toBe(v1);
    expect(v1Load('load')).toBe('load');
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
    expect(readHostMessage({ type: 'openplan3d', version: 1, kind: 'load', project: {}, catalog: [good] }).kind).toBe('load');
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
