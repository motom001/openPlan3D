import { describe, expect, it } from 'vitest';
import type { CustomModelDef } from '$lib/models/types';
import type { HostCatalogItem } from '$lib/services/hostCatalog';
import { ownObjects } from '$lib/utils/ownObjects';

const sha = (n: number) => n.toString(16).padStart(64, '0');
const host = (id: string, name: string, file: number, extra: Partial<HostCatalogItem> = {}): HostCatalogItem =>
  ({ id, name, width: 33, depth: 20, height: 35, model: `/m/${id}.glb`, sha256: sha(file), ...extra });
const model = (id: string, name: string, file: number, extra: Partial<CustomModelDef> = {}): CustomModelDef =>
  ({ id, name, assetName: `${id}.glb`, sourceFilename: `${id}.glb`, sha256: sha(file), byteLength: 1, width: 33, depth: 20, height: 35, ...extra });

describe('ownObjects', () => {
  it('lists the host objects first, then the project models that are none of them', () => {
    const objects = ownObjects([host('pkg:meter', 'Gas meter', 1)], [model('a', 'Garden gnome', 2, { width: 10 })]);
    expect(objects.map(object => [object.key, object.source, object.name])).toEqual([
      ['host:pkg:meter', 'host', 'Gas meter'], ['model:a', 'model', 'Garden gnome']]);
  });

  it('shows a model placed from a host object once, as the host object', () => {
    expect(ownObjects([host('pkg:meter', 'Gas meter', 1)], [model('a', 'Gas meter', 1)]).map(object => object.key)).toEqual(['host:pkg:meter']);
  });

  it('counts every look of a host object as that object', () => {
    const item = host('pkg:cab', 'Cabinet', 1, { variants: [{ key: 'closed', name: 'Closed', model: '/a.glb', sha256: sha(1) }, { key: 'glass', name: 'Glass', model: '/b.glb', sha256: sha(3) }] });
    const looks = [model('a', 'Cabinet (glass)', 3), model('b', 'Cabinet', 9, { variant: { group: 'pkg:cab', key: 'x', name: 'X' } })];
    expect(ownObjects([item], looks).map(object => object.key)).toEqual(['host:pkg:cab']);
  });

  it('takes the same object imported by hand, with its name and size, for the host one', () => {
    expect(ownObjects([host('pkg:meter', 'Gas meter', 1)], [model('a', ' gas Meter ', 2, { width: 33.2 })]).map(object => object.key)).toEqual(['host:pkg:meter']);
    expect(ownObjects([host('pkg:meter', 'Gas meter', 1)], [model('a', 'Gas meter', 2, { height: 80 })]).map(object => object.key)).toEqual(['host:pkg:meter', 'model:a']);
  });

  it('shows one card for several looks or copies of the same own model', () => {
    const looks = [model('a', 'Lamp', 1, { variant: { group: 'lamp', key: 'a', name: 'A' } }), model('b', 'Lamp', 2, { variant: { group: 'lamp', key: 'b', name: 'B' } }), model('c', 'Lamp copy', 1)];
    expect(ownObjects([], looks).map(object => object.key)).toEqual(['model:a']);
  });
});
