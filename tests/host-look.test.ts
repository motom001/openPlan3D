import { describe, expect, it } from 'vitest';
import { applyHostLook, readHostLook } from '../src/lib/services/hostLook';

describe('host look (#208)', () => {
  it('takes plain colours and nothing else', () => {
    expect(readHostLook({ accent: '#1f4e79', ink: '#17202B', surface: '#fff', line: 'red', muted: 'url(x)', extra: '#000' }))
      .toEqual({ accent: '#1f4e79', ink: '#17202B', surface: '#fff' });
    expect(readHostLook({ accent: '#1f4e79;background:url(x)' })).toBeUndefined();
    expect(readHostLook('dark')).toBeUndefined();
    expect(readHostLook(null)).toBeUndefined();
  });

  it('puts the colours on the page and takes them away again', () => {
    // A stand-in for <html>: only what applyHostLook touches.
    const vars = new Map<string, string>();
    const classes = new Set<string>();
    const root = {
      style: {
        setProperty: (name: string, value: string) => vars.set(name, value),
        removeProperty: (name: string) => vars.delete(name),
        getPropertyValue: (name: string) => vars.get(name) ?? '',
      },
      classList: {
        toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
        contains: (name: string) => classes.has(name),
      },
    } as unknown as HTMLElement;
    applyHostLook({ accent: '#1f4e79', accentSoft: '#e4eaef' }, root);
    expect(root.classList.contains('host-look')).toBe(true);
    expect(root.style.getPropertyValue('--host-accent')).toBe('#1f4e79');
    expect(root.style.getPropertyValue('--host-accent-soft')).toBe('#e4eaef');
    applyHostLook(undefined, root);
    expect(root.classList.contains('host-look')).toBe(false);
    expect(root.style.getPropertyValue('--host-accent')).toBe('');
  });
});
