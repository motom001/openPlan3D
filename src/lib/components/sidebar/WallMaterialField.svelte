<script lang="ts">
  import { t } from '$lib/i18n';
  import { WALL_MATERIALS, type Wall, type WallMaterial } from '$lib/models/types';
  import { updateWall } from '$lib/stores/project';

  /** What the wall is built of (#238); "not set" unless someone said. */
  let { wall }: { wall: Wall } = $props();

  function pick(event: Event) {
    const value = (event.currentTarget as HTMLSelectElement).value;
    updateWall(wall.id, { material: value === '' ? undefined : (value as WallMaterial) });
  }
</script>

<label class="block">
  <span class="text-xs text-gray-500">{$t('wallProperties.builtOf')}</span>
  <select value={wall.material ?? ''} onchange={pick} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
    <option value="">{$t('wallProperties.builtOfUnset')}</option>
    {#each WALL_MATERIALS as material (material)}
      <option value={material}>{$t(`wallBuild.${material}`)}</option>
    {/each}
  </select>
</label>
