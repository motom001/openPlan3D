<script lang="ts">
  import { t } from '$lib/i18n';
  import { activeFloor, currentProject, detectedRoomsStore } from '$lib/stores/project';
  import { openingAreaInside, stairOpenings } from '$lib/utils/stairwell';
  import { projectSettings, formatArea, formatLength } from '$lib/stores/settings';
  import type { Room, Wall, RoomCategory } from '$lib/models/types';
  import { resolveRoomGeometry } from '$lib/utils/roomDetection';
  import { statedRooms } from '$lib/utils/statedRoomArea';
  import { roomHoles } from '$lib/utils/roomNesting';
  import { interiorRoomArea } from '$lib/utils/interiorArea';

  // Auto subscriptions end when the summary dialog closes.
  let floor = $derived($activeFloor);
  let detectedRooms = $derived($detectedRoomsStore);
  let settings = $derived($projectSettings);
  type SummaryCategory = RoomCategory | 'uncategorized';

  // Geometry supplies current areas; saved boundaries supply names/categories.
  // A stairwell from the floor below is no floor area (#93), so its part comes off each room.
  let openings = $derived(floor ? stairOpenings($currentProject?.floors ?? [floor], floor.id) : []);
  let openArea = $derived.by(() => {
    const cut = new Map<string, number>();
    if (!floor || !openings.length) return cut;
    for (const { room, polygon } of resolveRoomGeometry(floor, detectedRooms)) {
      if (!room.floorOpening) cut.set(room.id, openingAreaInside(polygon, openings) / 10000);
    }
    return cut;
  });
  let allRooms = $derived(floor ? statedRooms(floor, settings.wallMeasureMode, detectedRooms).map(r => openArea.has(r.id) ? { ...r, area: Math.max(0, r.area - openArea.get(r.id)!) } : r) : []);

  let totalArea = $derived(allRooms.reduce((sum: number, r: Room) => sum + r.area, 0));
  /**
   * Areas between the wall faces (clear dimensions), split by what the rooms are for (#132):
   * living rooms (indoor and rooms without a known type), side rooms (utility, garage) and outdoor.
   * Null when a room's outline cannot be measured that way.
   */
  let clearAreas = $derived.by(() => {
    if (!floor) return { living: 0, side: 0, outdoor: 0 };
    const geometry = resolveRoomGeometry(floor, detectedRooms);
    const holes = roomHoles(geometry.map(item => item.polygon));
    const sums = { living: 0, side: 0, outdoor: 0 };
    for (let i = 0; i < geometry.length; i++) {
      if (geometry[i].room.floorOpening) continue;
      const area = interiorRoomArea(geometry[i].polygon, holes[i], floor.walls);
      if (area === null) return null;
      const clear = Math.max(0, area - (openArea.get(geometry[i].room.id) ?? 0));
      const type = geometry[i].room.roomType;
      if (type === 'outdoor') sums.outdoor += clear;
      else if (type === 'utility' || type === 'garage') sums.side += clear;
      else sums.living += clear;
    }
    return sums;
  });
  let uncategorizedCount = $derived(allRooms.filter(r => r.roomType !== undefined && !['indoor', 'outdoor', 'garage', 'utility'].includes(r.roomType)).length);
  /** The shares of each room are a chart nobody needs first, so they show on request. */
  let showShares = $state(false);

  // Quick stats
  let totalWalls = $derived(floor?.walls.length ?? 0);
  let totalDoors = $derived(floor?.doors.length ?? 0);
  let totalWindows = $derived(floor?.windows.length ?? 0);

  function calcWallLength(wall: Wall): number {
    if (wall.curvePoint) {
      let len = 0; const N = 20;
      let px = wall.start.x, py = wall.start.y;
      for (let i = 1; i <= N; i++) {
        const t = i / N, mt = 1 - t;
        const nx = mt*mt*wall.start.x + 2*mt*t*wall.curvePoint.x + t*t*wall.end.x;
        const ny = mt*mt*wall.start.y + 2*mt*t*wall.curvePoint.y + t*t*wall.end.y;
        len += Math.hypot(nx - px, ny - py); px = nx; py = ny;
      }
      return len;
    }
    return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
  }

  let totalWallLength = $derived((floor?.walls ?? []).reduce((s: number, w: Wall) => s + calcWallLength(w), 0));
</script>

<div class="space-y-3">
  <!-- The number people look for comes first: the living area between the walls (#28, #132). -->
  <div class="rounded-lg bg-gray-50 p-3 text-xs text-gray-700" data-testid="interior-area-summary">
    <div class="flex items-baseline justify-between gap-2">
      <span class="text-sm font-semibold">{$t('areaSummary.livingArea')}</span>
      <strong class="text-lg text-gray-900">{clearAreas === null ? $t('areaSummary.unavailable') : formatArea(clearAreas.living, settings.units)}</strong>
    </div>
    <p class="mt-1 text-gray-500">{$t('areaSummary.livingAreaHelp')}</p>
  </div>

  <dl class="divide-y divide-gray-100 rounded-lg border border-gray-100 text-xs">
    {#if clearAreas && clearAreas.side > 0}
      <div class="px-3 py-2">
        <div class="flex items-baseline justify-between gap-2"><dt class="font-medium text-gray-700">{$t('areaSummary.sideRooms')}</dt><dd class="font-medium text-gray-800">{formatArea(clearAreas.side, settings.units)}</dd></div>
        <p class="mt-0.5 text-gray-500">{$t('areaSummary.sideRoomsHelp')}</p>
      </div>
    {/if}
    {#if clearAreas && clearAreas.outdoor > 0}
      <div class="px-3 py-2">
        <div class="flex items-baseline justify-between gap-2"><dt class="font-medium text-gray-700">{$t('areaSummary.outdoorArea')}</dt><dd class="font-medium text-gray-800">{formatArea(clearAreas.outdoor, settings.units)}</dd></div>
        <p class="mt-0.5 text-gray-500">{$t('areaSummary.outdoorAreaHelp')}</p>
      </div>
    {/if}
    <div class="px-3 py-2">
      <div class="flex items-baseline justify-between gap-2"><dt class="font-medium text-gray-700">{$t('areaSummary.totalArea')}</dt><dd class="font-medium text-gray-800">{formatArea(totalArea, settings.units)}</dd></div>
      <p class="mt-0.5 text-gray-500">{$t('areaSummary.centerlineHelp')}</p>
    </div>
    {#if uncategorizedCount > 0}
      <div class="px-3 py-2">
        <div class="flex items-baseline justify-between gap-2"><dt class="font-medium text-gray-700">{$t('areaSummary.uncategorized')}</dt><dd class="text-gray-600">{$t(uncategorizedCount === 1 ? 'areaSummary.roomCountOne' : 'areaSummary.roomCount', { count: uncategorizedCount })}</dd></div>
        <p class="mt-0.5 text-gray-500">{$t('areaSummary.uncategorizedHelp')}</p>
      </div>
    {/if}
  </dl>

  <p class="text-xs text-gray-500">
    {allRooms.length} {$t('areaSummary.rooms')} · {$t('areaSummary.openingCounts', { doors: totalDoors, windows: totalWindows })} · {$t('areaSummary.wallLength')} {formatLength(totalWallLength, settings.units)}
  </p>

  <!-- Per-Room Breakdown: names and areas; the chart of shares only on request. -->
  {#if allRooms.length > 0}
    <div>
      <div class="mb-1.5 flex items-center justify-between gap-2">
        <h4 class="text-xs font-semibold text-gray-500 uppercase">{$t('areaSummary.roomBreakdown')}</h4>
        <button class="text-xs text-blue-700 underline" aria-pressed={showShares} onclick={() => showShares = !showShares}>{$t(showShares ? 'areaSummary.hideShares' : 'areaSummary.showShares')}</button>
      </div>
      <div class="space-y-0.5">
        {#each allRooms as room}
          {@const pct = totalArea > 0 ? (room.area / totalArea * 100) : 0}
          <div class="flex items-center gap-1.5 text-xs px-1 py-1">
            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between">
                <span class="text-gray-700 truncate">{room.name}</span>
                <span class="text-gray-500 ml-1 shrink-0">{formatArea(room.area, settings.units)}</span>
              </div>
              {#if showShares}
                <div class="w-full bg-gray-200 rounded-full h-1 mt-0.5">
                  <div class="bg-blue-400 h-1 rounded-full" style="width: {Math.min(pct, 100)}%"></div>
                </div>
              {/if}
            </div>
            {#if showShares}<span class="text-[10px] text-gray-400 w-8 text-right shrink-0">{pct.toFixed(0)}%</span>{/if}
          </div>
        {/each}
      </div>
    </div>
  {:else}
    <p class="text-xs text-gray-400 text-center py-4">{$t('areaSummary.noRooms')}<br/>{$t('areaSummary.drawWalls')}</p>
  {/if}
</div>
