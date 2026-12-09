import type { Project } from '$lib/models/types';

/** The only picture form a project package carries; mirrors the check in projectPackage.ts. */
export const EMBEDDED_RASTER = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/]*={0,2}$/;
const RASTER_TYPE = /^image\/(?:png|jpeg|gif|webp|avif)$/;
const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;

export interface PreparedPackageImages {
  /** A copy of the project whose pictures are all embedded raster images. */
  project: Project;
  /** How many pictures could not be embedded and were left out of the package. */
  skipped: number;
}

/** Fetch a picture stored outside the plan (a server address, blob: or other data: URL) as an embedded raster image. */
export async function embedRasterImage(url: string, fetchImpl: typeof fetch = fetch): Promise<string | undefined> {
  if (typeof url !== 'string' || !url) return undefined;
  try {
    const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(FETCH_TIMEOUT_MS) : undefined;
    const response = await fetchImpl(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
    if (!response.ok) return undefined;
    const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!RASTER_TYPE.test(type)) return undefined;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return undefined;
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(text)}`;
  } catch {
    return undefined;
  }
}

/**
 * Get a project ready for a package download: pictures stored outside the plan
 * (an aerial photo on the server, a tracing image by address) are fetched and embedded.
 * A picture that cannot be fetched as PNG, JPEG, GIF, WebP or AVIF is left out of the
 * package copy instead of failing the whole export; the JSON backup still keeps it.
 */
export async function preparePackageImages(source: Project, fetchImpl: typeof fetch = fetch): Promise<PreparedPackageImages> {
  const project = structuredClone(source);
  let skipped = 0;
  for (const floor of project.floors ?? []) {
    const url = floor.backgroundImage?.dataUrl;
    if (!floor.backgroundImage || (typeof url === 'string' && EMBEDDED_RASTER.test(url))) continue;
    const embedded = await embedRasterImage(url as string, fetchImpl);
    if (embedded) floor.backgroundImage.dataUrl = embedded;
    else { delete floor.backgroundImage; skipped++; }
  }
  if (project.customEntourage) {
    const kept = [];
    for (const item of project.customEntourage) {
      if (typeof item.dataUrl === 'string' && EMBEDDED_RASTER.test(item.dataUrl)) { kept.push(item); continue; }
      const embedded = await embedRasterImage(item.dataUrl, fetchImpl);
      if (embedded) kept.push({ ...item, dataUrl: embedded });
      else skipped++;
    }
    project.customEntourage = kept;
  }
  return { project, skipped };
}
