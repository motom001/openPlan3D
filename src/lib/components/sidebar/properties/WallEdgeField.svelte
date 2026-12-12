<script lang="ts">
  // What a wall is on the free edge of a balcony or terrace (#337): a wall, a railing, a parapet,
  // a fence or open. Choosing an edge for a plain wall makes it railing-high and thin.
  import { WALL_EDGES, type Wall, type WallEdge } from '$lib/models/types';
  import { t } from '$lib/i18n';
  import { updateWall } from '$lib/stores/project';
  import { edgeWall } from '$lib/stores/outdoorAreas';
  let { wall }: { wall: Wall } = $props();
  function choose(value: string) {
    if (value === 'wall') { updateWall(wall.id, { edge: undefined }); return; }
    const edge = value as WallEdge;
    const full = edgeWall(edge);
    updateWall(wall.id, wall.edge ? { edge, thickness: full.thickness } : full);
  }
</script>

<label class="block">
  <span class="text-xs text-gray-500">{$t('wallEdge.label')}</span>
  <select data-wall-edge value={wall.edge ?? 'wall'} disabled={!!wall.locked} onchange={(e) => choose(e.currentTarget.value)} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
    <option value="wall">{$t('wallEdge.wall')}</option>
    {#each WALL_EDGES as edge (edge)}<option value={edge}>{$t(`wallEdge.${edge}`)}</option>{/each}
  </select>
</label>
