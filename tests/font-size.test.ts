import { expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// One smallest text size for the whole interface: Tailwind's text-xs (12 px). Thomas found the
// object names under Objects too small and the sizes too many; nothing smaller comes back.
const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? files(path) : /\.(svelte|ts)$/.test(name) ? [path] : [];
});

it('uses no text size below 12 px in the interface', () => {
  const small = files('src/lib/components').concat(files('src/routes')).flatMap(path =>
    [...readFileSync(path, 'utf8').matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)].filter(m => Number(m[1]) < 12).map(m => `${path}: ${m[0]}`));
  expect(small).toEqual([]);
});
