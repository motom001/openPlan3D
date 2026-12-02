<script lang="ts">
  /**
   * One place to switch what the plan shows (#24): every layer as a checkbox, plus quick presets.
   * The same switches apply to 2D, 3D and exports.
   */
  import { currentProject, layerVisibility, serviceLineLayers } from '$lib/stores/project';
  import { SERVICE_LINE_KINDS, SERVICE_LINE_COLORS } from '$lib/utils/serviceLines';
  import type { ServiceLineKind } from '$lib/models/types';
  import type { TranslationKey } from '$lib/i18n';
  import { projectSettings } from '$lib/stores/settings';
  import { getFloorBelow } from '$lib/utils/floors';
  import { t } from '$lib/i18n';

  type Layers = typeof $layerVisibility;
  type LayerKey = keyof Layers;

  const items: [LayerKey, Parameters<typeof $t>[0]][] = [
    ['walls', 'layers.walls'], ['doors', 'layers.doors'], ['windows', 'layers.windows'],
    ['furniture', 'layers.furniture'], ['stairs', 'layers.stairs'], ['columns', 'layers.columns'],
    ['guides', 'layers.guides'], ['measurements', 'layers.measurements'],
    ['annotations', 'layerVisibility.dimensions'], ['textAnnotations', 'layers.textAnnotations'],
  ];

  /** The building itself: what a plan without furniture, notes or helpers shows. */
  const PLAN_ONLY: Partial<Layers> = {
    walls: true, doors: true, windows: true, stairs: true, columns: true, roomLabels: true,
    furniture: false, entourage: false, guides: false, measurements: false, annotations: false, textAnnotations: false,
  };
  const presets = [
    { key: 'layerPresets.planOnly', layers: PLAN_ONLY },
    { key: 'layerPresets.withFurniture', layers: { ...PLAN_ONLY, furniture: true, entourage: true } },
    { key: 'layerPresets.everything', layers: Object.fromEntries(Object.keys($layerVisibility).map(key => [key, true])) as Partial<Layers> },
  ] as const;

  const floorBelow = $derived(getFloorBelow($currentProject));
  const toggleLine = (kind: ServiceLineKind) => serviceLineLayers.update(v => ({ ...v, [kind]: !v[kind] }));
  const lineKinds = $derived(new Set(($currentProject?.floors ?? []).flatMap(floor => floor.serviceLines ?? []).map(line => line.kind)));
  const toggle = (key: LayerKey) => layerVisibility.update(v => ({ ...v, [key]: !v[key] }));
  const apply = (layers: Partial<Layers>) => layerVisibility.update(v => ({ ...v, ...layers }));
  const active = (layers: Partial<Layers>) => Object.entries(layers).every(([key, value]) => $layerVisibility[key as LayerKey] === value);
</script>

<div class="text-xs text-gray-700">
  <div class="font-semibold mb-2">{$t('layers.title')}</div>
  <div class="flex flex-wrap gap-1 mb-2" role="group" aria-label={$t('layerPresets.title')}>
    {#each presets as preset (preset.key)}
      <button
        type="button"
        class="px-2 py-1 rounded-full border transition-colors {active(preset.layers) ? 'bg-blue-600 border-blue-600 text-white' : 'border-gray-300 hover:bg-gray-100'}"
        aria-pressed={active(preset.layers)}
        onclick={() => apply(preset.layers)}
      >{$t(preset.key)}</button>
    {/each}
  </div>
  {#each items as [key, label] (key)}
    <label class="flex items-center gap-2 py-0.5 cursor-pointer hover:bg-gray-50 rounded px-1">
      <input type="checkbox" checked={$layerVisibility[key]} onchange={() => toggle(key)} class="accent-blue-500" />
      <span>{$t(label)}</span>
    </label>
  {/each}
  <!-- Service lines (#83): one layer per kind, hidden until switched on -->
  <div class="font-semibold mt-2 mb-1">{$t('serviceLines.layers')}</div>
  {#each SERVICE_LINE_KINDS as kind (kind)}
    <label class="flex items-center gap-2 py-0.5 cursor-pointer hover:bg-gray-50 rounded px-1" class:text-gray-400={!lineKinds.has(kind)}>
      <input type="checkbox" checked={$serviceLineLayers[kind]} onchange={() => toggleLine(kind)} class="accent-blue-500" />
      <span class="w-2.5 h-2.5 rounded-full" style="background: {SERVICE_LINE_COLORS[kind]}" aria-hidden="true"></span>
      <span>{$t(`serviceLines.kind.${kind}` as TranslationKey)}</span>
    </label>
  {/each}
  <hr class="my-1 border-gray-100" />
  <label class="flex items-center gap-2 py-0.5 cursor-pointer hover:bg-gray-50 rounded px-1" class:opacity-40={!floorBelow}>
    <input type="checkbox" checked={$layerVisibility.floorBelow} disabled={!floorBelow} onchange={() => toggle('floorBelow')} class="accent-blue-500" />
    <span>{floorBelow ? $t('layerVisibility.belowNamed', { name: floorBelow.name }) : $t('layerVisibility.below')}</span>
  </label>
  <label class="flex items-center gap-2 py-0.5 cursor-pointer hover:bg-gray-50 rounded px-1">
    <input type="checkbox" checked={$layerVisibility.roomLabels} onchange={() => toggle('roomLabels')} class="accent-blue-500" />
    <span>{$t('layerVisibility.roomLabels')}</span>
  </label>
  <label class="flex items-center gap-2 py-0.5 cursor-pointer hover:bg-gray-50 rounded px-1">
    <input type="checkbox" checked={$projectSettings.showDimensions} onchange={() => projectSettings.update(s => ({ ...s, showDimensions: !s.showDimensions }))} class="accent-blue-500" />
    <span>{$t('layerVisibility.automaticDimensions')}</span>
  </label>
</div>
