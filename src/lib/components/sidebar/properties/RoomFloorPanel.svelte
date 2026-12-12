<script lang="ts">
  // Colour and floor of a room: the quick picks (texture photos), and a floor described by material,
  // pattern and colours (#352).
  import type { FloorFinish, FloorFinishMaterial, FloorFinishPattern, Room } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { roomColorLabels, floorGroupLabels, floorMaterialLabels } from '$lib/i18n/roomPropertyLabels';
  import { floorFinishMaterialLabels, floorFinishPatternLabels } from '$lib/i18n/floorFinishLabels';
  import { floorMaterials } from '$lib/utils/materials';
  import { catalogAssetUrl } from '$lib/utils/catalogAssetUrl';
  import { FLOOR_FINISH_MATERIALS, FLOOR_FINISH_PATTERNS, TWO_COLOUR_PATTERNS, defaultFloorFinish, finishColours, floorFinishCanvas, withColour, withMaterial, withPattern } from '$lib/utils/floorFinish';

  let { room, onchange }: { room: Room; onchange: (updates: { floorTexture?: string; color?: string; floor?: FloorFinish | undefined }) => void } = $props();

  const roomColorPresets = [
    { name: 'White', color: '#ffffff' },
    { name: 'Cream', color: '#fffdd0' },
    { name: 'Beige', color: '#f5f5dc' },
    { name: 'Light Gray', color: '#d1d5db' },
    { name: 'Warm Gray', color: '#b8a082' },
    { name: 'Sage Green', color: '#d4e2d4' },
    { name: 'Light Blue', color: '#dbeafe' },
    { name: 'Blush Pink', color: '#f4c2c2' },
    { name: 'Lavender', color: '#e6e6fa' },
    { name: 'Butter Yellow', color: '#fff8dc' },
  ];
  const floorTexPaths: Record<string, string> = {
    'light-oak': catalogAssetUrl(`/textures/floor-light-oak.webp`), 'walnut': catalogAssetUrl(`/textures/floor-walnut.webp`),
    'bamboo': catalogAssetUrl(`/textures/floor-bamboo.webp`), 'laminate': catalogAssetUrl(`/textures/floor-laminate.webp`),
    'ceramic-white': catalogAssetUrl(`/textures/floor-tile-white.webp`), 'ceramic-gray': catalogAssetUrl(`/textures/floor-tile-gray.webp`),
    'porcelain': catalogAssetUrl(`/textures/floor-porcelain.webp`),
    'marble-white': catalogAssetUrl(`/textures/floor-marble-white.webp`), 'marble-dark': catalogAssetUrl(`/textures/floor-marble-dark.webp`),
    'carpet-beige': catalogAssetUrl(`/textures/floor-carpet-beige.webp`), 'carpet-gray': catalogAssetUrl(`/textures/floor-carpet-gray.webp`),
    'concrete': catalogAssetUrl(`/textures/floor-concrete.webp`), 'slate': catalogAssetUrl(`/textures/floor-slate.webp`),
    'vinyl': catalogAssetUrl(`/textures/floor-vinyl.webp`),
  };
  const textureGroups = [
    { label: '🎨 Plain', ids: ['none'] },
    { label: '🪵 Wood', ids: ['light-oak', 'walnut', 'bamboo', 'laminate'] },
    { label: '🔲 Tile', ids: ['ceramic-white', 'ceramic-gray', 'porcelain', 'vinyl'] },
    { label: '🪨 Stone', ids: ['marble-white', 'marble-dark', 'concrete', 'slate'] },
    { label: '🧶 Carpet', ids: ['carpet-beige', 'carpet-gray'] },
  ];

  // A quick pick replaces a floor described by material, pattern and colours.
  const onRoomFloor = (texture: string) => onchange({ floorTexture: texture, floor: undefined });
  const onRoomColor = (color: string) => onchange({ color });
  const setFinish = (floor: FloorFinish) => onchange({ floor });
  let colours = $derived(room.floor ? finishColours(room.floor) : null);
  let preview = $derived(room.floor ? floorFinishCanvas(room.floor)?.toDataURL() ?? '' : '');
</script>

<div role="group" aria-labelledby="room-floor-color-label">
  <span id="room-floor-color-label" class="text-xs text-gray-500 mb-1.5 block">{$t('roomProperties.floorColor')}</span>
  <div class="grid grid-cols-5 gap-1.5 mb-2">
    {#each roomColorPresets as preset}
      <button
        class="w-7 h-7 rounded-md border-2 hover:border-gray-300 transition-colors {room.color === preset.color ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
        style="background-color: {preset.color}"
        title={$t(roomColorLabels[preset.name])}
        onclick={() => onRoomColor(preset.color)}
      ></button>
    {/each}
  </div>
  <div class="flex items-center gap-2">
    <span class="text-xs text-gray-500">{$t('furnitureProperties.custom')}</span>
    <input type="color" aria-label={$t('furnitureProperties.customColor')} value={room.color ?? '#ffffff'} oninput={(e) => onRoomColor((e.target as HTMLInputElement).value)} class="w-8 h-6 rounded border border-gray-200 cursor-pointer" />
  </div>
</div>
<div data-room-floor-materials role="group" aria-label={$t('roomProperties.floorMaterial')}>
  <div class="flex items-center gap-1 mb-2">
    <span class="text-xs text-gray-500">{$t('roomProperties.floorMaterial')}</span>
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-gray-400">
      <path d="M3 3h18v18H3z"/>
      <path d="M8 8h8v8H8z"/>
    </svg>
  </div>
  <div class="space-y-3">
    {#each textureGroups as group}
      <div>
        <span class="text-xs font-medium text-gray-600 mb-1.5 block">{$t(floorGroupLabels[group.label])}</span>
        <div class="grid grid-cols-3 gap-1.5">
          {#each group.ids as matId}
            {@const mat = floorMaterials.find(m => m.id === matId)}
            {#if mat}
              {@const texPath = floorTexPaths[mat.id] ?? ''}
              <button
                class="p-1 rounded-lg border-2 hover:border-gray-300 transition-all text-xs {room.floorTexture === mat.id ? 'border-blue-500 ring-2 ring-blue-200 shadow-sm' : 'border-gray-200'}"
                title={$t(floorMaterialLabels[mat.id])}
                aria-pressed={room.floorTexture === mat.id}
                onclick={() => onRoomFloor(mat.id)}
              >
                <div
                  class="w-full h-12 rounded-md mb-1 overflow-hidden"
                  style={texPath ? `background-image: url(${texPath}); background-size: cover; background-position: center;` : `background-color: ${mat.id === 'none' ? (room.color ?? mat.color) : mat.color}`}
                ></div>
                <div class="text-center leading-3 text-[10px] text-gray-600 truncate">{$t(floorMaterialLabels[mat.id])}</div>
              </button>
            {/if}
          {/each}
        </div>
      </div>
    {/each}
  </div>
</div>

<section data-floor-finish class="mt-3 rounded-lg border border-gray-200 p-2" aria-label={$t('floorFinish.heading')}>
  <div class="flex items-center justify-between gap-2">
    <span class="text-xs font-medium text-gray-600">{$t('floorFinish.heading')}</span>
    {#if room.floor}
      <button type="button" class="text-xs text-blue-700 hover:underline" onclick={() => onchange({ floor: undefined })}>{$t('floorFinish.useQuickPick')}</button>
    {:else}
      <button type="button" class="text-xs text-blue-700 hover:underline" onclick={() => setFinish(defaultFloorFinish())}>{$t('floorFinish.define')}</button>
    {/if}
  </div>
  {#if room.floor && colours}
    {@const floor = room.floor}
    <div data-floor-finish-preview class="mt-2 h-10 rounded-md border border-gray-200" style={preview ? `background-image: url(${preview}); background-size: 80px 80px;` : `background-color: ${colours[0]}`}></div>
    <div class="mt-2 grid grid-cols-2 gap-2">
      <label class="block">
        <span class="text-xs text-gray-500">{$t('floorFinish.material')}</span>
        <select class="w-full px-1 py-1 border border-gray-200 rounded text-sm" value={floor.material} onchange={(e) => setFinish(withMaterial(floor, e.currentTarget.value as FloorFinishMaterial))}>
          {#each FLOOR_FINISH_MATERIALS as material}<option value={material}>{$t(floorFinishMaterialLabels[material])}</option>{/each}
        </select>
      </label>
      <label class="block">
        <span class="text-xs text-gray-500">{$t('floorFinish.pattern')}</span>
        <select class="w-full px-1 py-1 border border-gray-200 rounded text-sm" value={floor.pattern} onchange={(e) => setFinish(withPattern(floor, e.currentTarget.value as FloorFinishPattern))}>
          {#each FLOOR_FINISH_PATTERNS as pattern}<option value={pattern}>{$t(floorFinishPatternLabels[pattern])}</option>{/each}
        </select>
      </label>
    </div>
    <div class="mt-2 flex items-center gap-3">
      <label class="flex items-center gap-1 text-xs text-gray-500">{$t('floorFinish.colour')}
        <input type="color" class="w-8 h-6 rounded border border-gray-200 cursor-pointer" value={colours[0]} onchange={(e) => setFinish(withColour(floor, 0, e.currentTarget.value))} />
      </label>
      {#if TWO_COLOUR_PATTERNS.has(floor.pattern)}
        <label class="flex items-center gap-1 text-xs text-gray-500">{$t(floor.pattern === 'checkerboard' ? 'floorFinish.secondColour' : 'floorFinish.jointColour')}
          <input type="color" class="w-8 h-6 rounded border border-gray-200 cursor-pointer" value={colours[1]} onchange={(e) => setFinish(withColour(floor, 1, e.currentTarget.value))} />
        </label>
      {/if}
    </div>
  {:else}
    <p class="mt-1 text-xs text-gray-500">{$t('floorFinish.help')}</p>
  {/if}
</section>
