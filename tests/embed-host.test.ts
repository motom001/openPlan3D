import { readHostCatalog } from '../src/lib/services/hostCatalog';
import { describe, expect, it } from 'vitest';
import { allowedOrigins, EMBED_PROTOCOL, plainProject, projectFromHost, readHostMessage } from '../src/lib/services/embedHost';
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

  it('refuses a plan in neither format', () => {
    expect(() => projectFromHost({ type: 'openplan3d', version: EMBED_PROTOCOL, kind: 'load', roomPlan: { hello: 1 } })).toThrow();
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
});
