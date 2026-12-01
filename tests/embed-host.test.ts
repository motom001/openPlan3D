import { describe, expect, it } from 'vitest';
import { addOutlines, allowedOrigins, EMBED_PROTOCOL, plainProject, projectFromHost, readHostMessage, readOutlines } from '../src/lib/services/embedHost';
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
