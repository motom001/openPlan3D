// Bill of materials and licence overview from package-lock.json (#46).
// `npm sbom` stops at SvelteKit's virtual "$app" package, so this reads the lockfile directly.
//   node tooling/sbom.mjs --sbom <file>      CycloneDX 1.5 JSON
//   node tooling/sbom.mjs --licenses <file>  Markdown overview
//   node tooling/sbom.mjs --check            fail on a licence that is not allowed
import { readFileSync, writeFileSync } from 'node:fs';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const allowed = JSON.parse(readFileSync('tooling/licenses-allowed.json', 'utf8'));
const args = process.argv.slice(2);
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

const components = Object.entries(lock.packages)
  .filter(([path, entry]) => path && !entry.link)
  .map(([path, entry]) => {
    const name = entry.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    return { path, name, version: entry.version, license: entry.license ?? 'UNKNOWN', dev: !!entry.dev, integrity: entry.integrity };
  })
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

/** Every licence id an expression names, e.g. "(MIT OR GPL-3.0-or-later)" → MIT, GPL-3.0-or-later. */
const ids = expression => expression.replace(/[()]/g, ' ').split(/\s+(?:AND|OR|WITH)\s+|\s+/).filter(Boolean);
/** An OR expression is fine when one side is allowed; an AND expression needs every part. */
function licenceAllowed(expression) {
  if (expression.includes(' OR ')) return expression.replace(/[()]/g, '').split(' OR ').some(part => licenceAllowed(part.trim()));
  return ids(expression).every(id => allowed.licenses.includes(id));
}

if (option('--sbom')) {
  const hash = integrity => {
    const [algorithm, value] = (integrity ?? '').split('-');
    return algorithm === 'sha512' ? [{ alg: 'SHA-512', content: Buffer.from(value, 'base64').toString('hex') }] : [];
  };
  const bom = {
    bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: { components: [{ type: 'application', name: 'tooling/sbom.mjs' }] },
      component: { type: 'application', name: pkg.name, version: pkg.version, licenses: [{ license: { id: pkg.license } }] },
    },
    components: components.map(c => ({
      type: 'library', 'bom-ref': `${c.name}@${c.version}`, name: c.name, version: c.version,
      scope: c.dev ? 'optional' : 'required',
      purl: `pkg:npm/${c.name.replaceAll('@', '%40')}@${c.version}`,
      licenses: c.license.includes(' ') ? [{ expression: c.license }] : [{ license: { id: c.license } }],
      hashes: hash(c.integrity),
    })),
  };
  writeFileSync(option('--sbom'), JSON.stringify(bom, null, 2) + '\n');
}

if (option('--licenses')) {
  const groups = new Map();
  for (const c of components) groups.set(c.license, [...(groups.get(c.license) ?? []), c]);
  const lines = [
    `# Licences in ${pkg.name} ${pkg.version}`, '',
    `${pkg.name} itself: ${pkg.license}. Bundled 3D models and textures: CC0, see MODEL_SOURCES.md.`, '',
    `${components.length} npm packages, ${components.filter(c => !c.dev).length} of them in \`dependencies\` (the server); the browser bundle is built from \`devDependencies\` as well, so every row counts.`, '',
    '| Licence | Packages | Of them in dependencies |', '| --- | ---: | ---: |',
    ...[...groups].sort((a, b) => b[1].length - a[1].length).map(([licence, list]) => `| ${licence} | ${list.length} | ${list.filter(c => !c.dev).length} |`),
    '',
    ...[...groups].sort((a, b) => a[0].localeCompare(b[0])).flatMap(([licence, list]) => [
      `## ${licence}`, '', list.map(c => `${c.name} ${c.version}${c.dev ? '' : ' (dependency)'}`).join(', '), '',
    ]),
  ];
  writeFileSync(option('--licenses'), lines.join('\n'));
}

if (args.includes('--check')) {
  const problems = components.filter(c => !(c.path in allowed.packages) && !licenceAllowed(c.license));
  for (const c of problems) console.error(`Not allowed: ${c.name} ${c.version} (${c.license}) – add it to tooling/licenses-allowed.json with a reason, or replace it.`);
  if (problems.length) process.exit(1);
  console.log(`Licences checked: ${components.length} packages, all allowed.`);
}
