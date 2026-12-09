import { expect, it, vi } from 'vitest';
import { preparePackageImages } from '$lib/services/projectPackageImages';
import { projectPackageBytes } from '$lib/services/projectPackage';
import { readPackageZip, packageJSON } from '$lib/utils/projectPackageZip';
import { roomProject } from './fixtures/project';

const pixel = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6WQAAAAASUVORK5CYII=', 'base64'));
const background = (dataUrl: string) => ({ dataUrl, position: { x: 0, y: 0 }, scale: 100, rotation: 0, opacity: 0.5, locked: true });
const png = () => new Response(pixel, { headers: { 'content-type': 'image/png' } });

it('embeds a picture stored outside the plan so the package export succeeds', async () => {
  const project: any = roomProject();
  project.floors[0].backgroundImage = background('https://example.invalid/aerial.png');
  expect(() => projectPackageBytes(project)).toThrow(/embedded raster images/);
  const fetchImpl = vi.fn(async () => png());
  const prepared = await preparePackageImages(project, fetchImpl as unknown as typeof fetch);
  expect(prepared.skipped).toBe(0);
  expect(prepared.project.floors[0].backgroundImage?.dataUrl).toBe(`data:image/png;base64,${Buffer.from(pixel).toString('base64')}`);
  expect(project.floors[0].backgroundImage.dataUrl).toBe('https://example.invalid/aerial.png');
  const files = readPackageZip(projectPackageBytes(prepared.project));
  expect(packageJSON(files['plan.json']).underlay).toBeDefined();
});

it('leaves out pictures it cannot fetch instead of failing the export', async () => {
  const project: any = roomProject();
  project.floors[0].backgroundImage = background('/api/aerial/missing.png');
  project.customEntourage = [
    { id: 'tree', name: 'Tree', dataUrl: 'https://example.invalid/tree.svg', aspect: 1 },
    { id: 'bush', name: 'Bush', dataUrl: `data:image/png;base64,${Buffer.from(pixel).toString('base64')}`, aspect: 1 },
  ];
  const fetchImpl = vi.fn(async (url: string) => url.endsWith('.svg')
    ? new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } })
    : new Response('missing', { status: 404 }));
  const prepared = await preparePackageImages(project, fetchImpl as unknown as typeof fetch);
  expect(prepared.skipped).toBe(2);
  expect(prepared.project.floors[0].backgroundImage).toBeUndefined();
  expect(prepared.project.customEntourage?.map(item => item.id)).toEqual(['bush']);
  expect(() => projectPackageBytes(prepared.project)).not.toThrow();
});

it('does not fetch pictures that are already embedded', async () => {
  const project: any = roomProject();
  project.floors[0].backgroundImage = background(`data:image/png;base64,${Buffer.from(pixel).toString('base64')}`);
  const fetchImpl = vi.fn();
  const prepared = await preparePackageImages(project, fetchImpl as unknown as typeof fetch);
  expect(fetchImpl).not.toHaveBeenCalled();
  expect(prepared.skipped).toBe(0);
});
