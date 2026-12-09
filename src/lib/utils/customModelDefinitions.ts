import { LOCAL_GLB_FILE_LIMIT } from './localGLB';
import { safePackagePath } from './projectPackageZip';
import type { CustomModelDoors } from '$lib/models/types';

function fail(message: string): never { throw new Error(`Invalid custom model: ${message}`); }
const object = (value: any): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
function text(value: unknown, limit: number, name: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) fail(`Invalid ${name}.`);
}

export const SLOT_NAME = /^[a-z][a-z0-9_]{0,19}$/;
export const PART_NODE = /^[a-z][a-z0-9_]{0,39}$/;
export const VARIANT_KEY = /^[a-z][a-z0-9_]{0,39}$/;
export const HEX_COLOR = /^#[0-9a-f]{6}$/;
/** An id a host app gives its own objects in embed mode (docs/embedding.md). */
export const HOST_ID = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,119}$/;

function validateColorSlots(value: unknown) {
  if (!Array.isArray(value) || value.length > 4) fail('Use at most 4 colour slots per model.');
  const slots = new Set<string>();
  for (const slot of value) {
    if (!object(slot) || typeof slot.slot !== 'string' || !SLOT_NAME.test(slot.slot) || slots.has(slot.slot)) fail('Colour slots need unique material names.');
    slots.add(slot.slot);
    text(slot.name, 80, 'colour slot name');
    if (!Array.isArray(slot.options) || !slot.options.length || slot.options.length > 24) fail('A colour slot needs 1 to 24 colours.');
    for (const option of slot.options) {
      if (!object(option) || typeof option.color !== 'string' || !HEX_COLOR.test(option.color)) fail('Invalid slot colour.');
      text(option.name, 80, 'colour name');
    }
  }
}

function validateOptionalParts(value: unknown) {
  if (!Array.isArray(value) || value.length > 8) fail('Use at most 8 optional parts per model.');
  const nodes = new Set<string>();
  for (const part of value) {
    if (!object(part) || typeof part.node !== 'string' || !PART_NODE.test(part.node) || nodes.has(part.node)) fail('Optional parts need unique node names.');
    nodes.add(part.node);
    text(part.name, 80, 'optional part name');
    if (typeof part.on !== 'boolean') fail('An optional part is on or off when placed.');
  }
}

/** At most 8 leaves: `{ swing: ['left' | 'right', …] }` or `{ slide: n }`. */
export function validDoors(value: unknown): value is CustomModelDoors {
  if (!object(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  if (keys[0] === 'swing') return Array.isArray(value.swing) && value.swing.length > 0 && value.swing.length <= 8 && value.swing.every(side => side === 'left' || side === 'right');
  return keys[0] === 'slide' && Number.isInteger(value.slide) && (value.slide as number) >= 2 && (value.slide as number) <= 8;
}

function validateVariant(value: unknown) {
  if (!object(value) || typeof value.key !== 'string' || !VARIANT_KEY.test(value.key)) fail('A model variant needs a key.');
  text(value.group, 128, 'variant group'); text(value.name, 80, 'variant name');
}

/** Structural project validation, not model admission or renderer permission.
 * web.json transports definitions separately from its ZIP assets, so detached
 * definitions are readable; when asset storage exists its references must resolve.
 * Loading must verify the original bytes/hash and run all GLB admission checks. */
export function validateCustomModelDefinitions(value: unknown, assets?: Record<string, string>): Set<string> {
  const ids = new Set<string>();
  if (value === undefined) return ids;
  if (!Array.isArray(value) || value.length > 64) fail('Use at most 64 model definitions per project.');
  for (const model of value) {
    if (!object(model)) fail('A model definition must be an object.');
    text(model.id, 128, 'model ID'); text(model.name, 256, 'model name');
    if (!/^[A-Za-z0-9_-]+$/.test(model.id) || ids.has(model.id)) fail('Model IDs must be unique identifiers.');
    ids.add(model.id);
    text(model.sourceFilename, 256, 'source filename');
    if (typeof model.assetName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,159}\.glb$/i.test(model.assetName) || !safePackagePath(model.assetName)) fail('Use a plain GLB attachment filename.');
    if (typeof model.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(model.sha256)) fail('Invalid source digest.');
    if (!Number.isSafeInteger(model.byteLength) || model.byteLength < 20 || model.byteLength > LOCAL_GLB_FILE_LIMIT) fail('Invalid source byte length.');
    for (const dimension of ['width', 'depth', 'height']) {
      if (typeof model[dimension] !== 'number' || !Number.isFinite(model[dimension]) || model[dimension] <= 0 || model[dimension] > 200_000_000) fail('Invalid model dimensions in centimeters.');
    }
    for (const [field, limit] of [['attribution', 2048], ['license', 256], ['sourceUrl', 2048]] as const) {
      if (model[field] !== undefined) text(model[field], limit, field);
    }
    if (model.sourceUrl !== undefined) {
      let url: URL;
      try { url = new URL(model.sourceUrl); } catch { fail('Invalid source URL.'); }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) fail('Use a public HTTP or HTTPS source URL.');
    }
    if (model.colorSlots !== undefined) validateColorSlots(model.colorSlots);
    if (model.optionalParts !== undefined) validateOptionalParts(model.optionalParts);
    if (model.variant !== undefined) validateVariant(model.variant);
    if (model.doors !== undefined && !validDoors(model.doors)) fail('Doors are a list of hinge sides (left or right) or a number of sliding panels, at most 8.');
    if (assets !== undefined) {
      const source = assets[`assets/${model.assetName}`];
      if (typeof source !== 'string') fail('The original model attachment is missing.');
      if (source.length !== Math.ceil(model.byteLength / 3) * 4) fail('The retained source length does not match its model definition.');
    }
  }
  return ids;
}
