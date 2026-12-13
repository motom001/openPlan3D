<script lang="ts">
  import PropertyHeading from './PropertyHeading.svelte';
  // Properties of a room. Moved out of PropertiesPanel.svelte; behaviour unchanged.
  import type { Floor, FloorFinish, Point, Room, RoomCategory } from '$lib/models/types';
  import RoomFloorPanel from './RoomFloorPanel.svelte';
  import { t, locale, translate, loadedLocales, type TranslationKey } from '$lib/i18n';
  import { roomTypeLabels } from '$lib/i18n/roomPropertyLabels';
  import { wallMaterialLabels } from '$lib/i18n/wallMaterialLabels';
  import { wallEditingMessage } from '$lib/i18n/wallEditingMessages';
  import { itemDetailLabels } from '$lib/i18n/itemDetailLabels';
  import { ROOM_TYPES } from '$lib/utils/itemDetails';
  import { activeFloor, addWall, beginUndoGroup, endUndoGroup, updateItemDetails, updateRoom, resizeRoomWalls, detectedRoomsStore } from '$lib/stores/project';
  import { formatLength, formatArea, parseLengthInput } from '$lib/stores/settings';
  import { getRoomPolygon } from '$lib/utils/roomDetection';
  import { roomRect, divisionWall } from '$lib/utils/roomResize';
  import { roomRectangle, roomStatedSize, planStatedRoomResize, ROOM_ANCHORS, type RoomAnchor, type RoomAxis } from '$lib/utils/roomRectangle';
  import { MIN_WALL_LENGTH } from '$lib/utils/wallEditing';
  import { wallColors } from '$lib/utils/materials';
  import { catalogAssetUrl } from '$lib/utils/catalogAssetUrl';
  import { projectSettings } from '$lib/stores/settings';
  import RoomSlopeArea from './RoomSlopeArea.svelte';
  import { displayLength, lengthUnit, dimensionInput as typedLength, scalarInput } from './lengthInput';
  let settings = $derived($projectSettings);
  const displayValue = (cm: number) => displayLength(cm, settings.units);
  const unitLabel = () => lengthUnit(settings.units);
  const dimensionInput = (e: Event, current: number, save: (cm: number) => void, zeroAllowed = false, max = Infinity) =>
    typedLength(e, current, save, settings.units, zeroAllowed, max);
  let { selectedRoom, floor, selectedRoomPolygon }: { selectedRoom: Room; floor: Floor; selectedRoomPolygon: Point[] | null } = $props();
  // Divide the room in two with a wall through the middle (#217).
  let selectedRoomRect = $derived(roomRect(getRoomPolygon(selectedRoom, floor.walls)));
  // Width and Depth of a rectangular room, stated the way Measure walls says (clear size in Edge to edge mode).
  let roomSize = $derived.by(() => {
    const rect = selectedRoomPolygon ? roomRectangle(selectedRoomPolygon) : null;
    return rect ? roomStatedSize(rect, floor.walls, settings.wallMeasureMode) : null;
  });
  let roomAnchor = $state<RoomAnchor>('top-left');
  let roomSizeError = $state<string | null>(null);
  let invalidRoomSize = $state(false);
  let roomSizeAnnouncement = $state('');
  // Reset when another room is selected, not when this one changes.
  const selectedId = $derived(selectedRoom.id);
  $effect(() => { void selectedId; roomAnchor = 'top-left'; roomSizeError = null; invalidRoomSize = false; roomSizeAnnouncement = ''; });
  const roomAnchorLabels: Record<RoomAnchor, TranslationKey> = { 'top-left': 'roomProperties.anchorTopLeft', 'top-right': 'roomProperties.anchorTopRight', 'bottom-left': 'roomProperties.anchorBottomLeft', 'bottom-right': 'roomProperties.anchorBottomRight' };

  function onRoomSize(e: Event, axis: RoomAxis) {
    const polygon = selectedRoomPolygon;
    if (!roomSize || !polygon) return;
    const input = e.target as HTMLInputElement;
    const parsed = parseLengthInput(input.value, settings.units);
    invalidRoomSize = parsed === null || parsed < MIN_WALL_LENGTH;
    roomSizeError = null;
    if (parsed !== null && parsed >= MIN_WALL_LENGTH && input.value.trim() !== String(displayValue(roomSize[axis]))) {
      roomSizeAnnouncement = '';
      roomSizeError = resizeRoomWalls(walls => planStatedRoomResize(walls, polygon, axis, parsed, roomAnchor, settings.wallMeasureMode));
      // The stores have updated by now: read the new size back for the announcement.
      if (!roomSizeError && roomSize) roomSizeAnnouncement = $t('roomProperties.resized', { width: formatLength(roomSize.width, settings.units), depth: formatLength(roomSize.depth, settings.units) });
    }
    if (roomSize) input.value = String(displayValue(roomSize[axis]));
  }




  function onDivideRoom(direction: 'across' | 'along') {
    if (!selectedRoomRect) return;
    const wall = divisionWall(selectedRoomRect, direction);
    addWall(wall.start, wall.end);
  }

  function updateDetectedRoom(id: string, updates: Partial<{ name: string; floorTexture: string; color: string; wallColor: string | undefined; floor: FloorFinish | undefined }>) {
    detectedRoomsStore.update(rooms => rooms.map(r => r.id === id ? { ...r, ...updates } : r));
  }

  function onRoomName(e: Event) {
    if (!selectedRoom) return;
    const name = (e.target as HTMLInputElement).value;
    updateRoom(selectedRoom.id, { name });
    updateDetectedRoom(selectedRoom.id, { name });
  }
  function onRoomWallColor(wallColor: string | undefined) {
    if (!selectedRoom) return;
    updateRoom(selectedRoom.id, { wallColor });
    updateDetectedRoom(selectedRoom.id, { wallColor });
  }
  function onRoomChange(updates: { floorTexture?: string; color?: string; floor?: FloorFinish | undefined }) {
    if (!selectedRoom) return;
    updateRoom(selectedRoom.id, updates);
    updateDetectedRoom(selectedRoom.id, updates);
  }

  /**
   * One room kind (#25): the list the iPhone export uses (details.roomType). Picking one fills an
   * empty or default name, and a garage counts as garage area. Older plans only had a preset name.
   */
  const ROOM_KIND_ICONS: Record<string, string> = {
    livingRoom: '🛋️', bedroom: '🛏️', kitchen: '🍳', bathroom: '🚿', diningRoom: '🍽️', laundryRoom: '🧺',
    office: '💻', hallway: '🚶', garage: '🚗', closet: '👔', pantry: '🥫', entryway: '🚪',
  };
  /** Names the former room-type list wrote into the room name. */
  const LEGACY_PRESET_NAMES: Record<string, string> = {
    'Living Room': 'livingRoom', 'Bedroom': 'bedroom', 'Kitchen': 'kitchen', 'Bathroom': 'bathroom', 'Dining Room': 'diningRoom',
    'Office': 'office', 'Hallway': 'hallway', 'Closet': 'closet', 'Laundry': 'laundryRoom', 'Garage': 'garage',
  };
  const ROOM_KIND_CATEGORY: Record<string, RoomCategory> = { garage: 'garage' };
  const roomCategoryLabels: Record<RoomCategory, TranslationKey> = {
    indoor: 'areaSummary.indoor', outdoor: 'areaSummary.outdoor', garage: 'areaSummary.garage', utility: 'areaSummary.utility',
  };

  /** True when the name is empty or one a room kind would have written, in any language. */
  function isDefaultRoomName(name: string): boolean {
    const trimmed = name.trim();
    if (!trimmed || LEGACY_PRESET_NAMES[trimmed] || /^(Room|Raum|Ambiente|Habitación|Pièce) \d+$/.test(trimmed)) return true;
    return ROOM_TYPES.some(kind => loadedLocales().some(language => translate(language, itemDetailLabels[kind]) === trimmed));
  }

  const roomKind = $derived.by(() => {
    if (!selectedRoom) return '';
    const stored = selectedRoom.details?.roomType;
    if (stored) return stored;
    return LEGACY_PRESET_NAMES[selectedRoom.name.trim()] ?? '';
  });

  function onRoomKind(e: Event) {
    const room = selectedRoom, floor = $activeFloor;
    if (!room || !floor) return;
    const kind = (e.currentTarget as HTMLSelectElement).value;
    beginUndoGroup();
    try {
      updateItemDetails({ floorId: floor.id, kind: 'rooms', id: room.id }, { roomType: kind || null });
      if (kind && isDefaultRoomName(room.name)) {
        const name = $t(itemDetailLabels[kind]);
        updateRoom(room.id, { name });
        updateDetectedRoom(room.id, { name });
      }
      const category = ROOM_KIND_CATEGORY[kind] ?? (room.roomType === 'garage' ? 'indoor' : undefined);
      if (category && category !== (room.roomType ?? 'indoor')) {
        updateRoom(room.id, { roomType: category });
        updateDetectedRoom(room.id, { roomType: category } as Partial<Room>);
      }
    } finally {
      endUndoGroup('Changed room kind');
    }
  }

  const wallTexPaths: Record<string, string> = {
    'red-brick': catalogAssetUrl(`/textures/brick.webp`), 'exposed-brick': catalogAssetUrl(`/textures/exposed-brick.webp`),
    'stone': catalogAssetUrl(`/textures/stone.webp`), 'wood-panel': catalogAssetUrl(`/textures/wood-panel.webp`),
    'concrete-block': catalogAssetUrl(`/textures/concrete.webp`), 'subway-tile': catalogAssetUrl(`/textures/subway-tile.webp`),
  };
</script>

<PropertyHeading icon="⬜" iconClass="bg-green-100" title={$t('roomProperties.heading')} />
<div class="space-y-3">
  <label class="block">
    <span class="text-xs text-gray-500">{$t('roomProperties.type')}</span>
    <select value={roomKind} onchange={onRoomKind} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="">{$t('itemDetails.unspecified')}</option>
      {#each ROOM_TYPES as kind (kind)}
        <option value={kind}>{ROOM_KIND_ICONS[kind] ?? ''} {$t(itemDetailLabels[kind])}</option>
      {/each}
    </select>
  </label>
  <label class="block">
    <span class="text-xs text-gray-500">{$t('roomProperties.name')}</span>
    <input type="text" value={selectedRoom.name} oninput={onRoomName} class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
  </label>
  <!-- The area category follows the room kind; it is only changed by hand where it differs (#25). -->
  <details class="text-xs text-gray-500" open={(selectedRoom.roomType ?? 'indoor') !== (ROOM_KIND_CATEGORY[roomKind] ?? 'indoor')}>
    <summary class="cursor-pointer select-none">{$t('roomProperties.categorySummary', { category: $t(roomCategoryLabels[selectedRoom.roomType ?? 'indoor'] ?? 'areaSummary.uncategorized') })}</summary>
    <label class="block">
    <span class="text-xs text-gray-500">{$t('roomProperties.category')}</span>
    <select value={selectedRoom.roomType ?? 'indoor'} onchange={(e) => { if (selectedRoom) { const v = (e.target as HTMLSelectElement).value as RoomCategory; updateRoom(selectedRoom.id, { roomType: v }); updateDetectedRoom(selectedRoom.id, { roomType: v } as any); } }} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      <option value="indoor">🏠 {$t('areaSummary.indoor')}</option>
      <option value="outdoor">🌳 {$t('areaSummary.outdoor')}</option>
      <option value="garage">🚗 {$t('areaSummary.garage')}</option>
      <option value="utility">🔧 {$t('areaSummary.utility')}</option>
    </select>
  </label>
  </details>
  <div>
    <span class="text-xs text-gray-500">{$t('roomProperties.area')}</span>
    <p class="text-sm text-gray-700">{formatArea(selectedRoom.area, settings.units)}</p>
  </div>
  <RoomSlopeArea {floor} polygon={getRoomPolygon(selectedRoom, floor.walls)} />
  {#if roomSize}
    <div role="group" aria-label={$t('roomProperties.size')} data-room-size class="space-y-3">
      <div class="grid grid-cols-2 gap-2">
        {#each ['width', 'depth'] as const as axis}
          <label class="block">
            <span class="text-xs text-gray-500">{$t(roomSize.clear ? (axis === 'width' ? 'roomProperties.widthEdge' : 'roomProperties.depthEdge') : (axis === 'width' ? 'roomProperties.width' : 'roomProperties.depth'))} ({unitLabel()})</span>
            <input type="text" value={displayValue(roomSize[axis])} onblur={(event) => onRoomSize(event, axis)} onkeydown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} aria-invalid={invalidRoomSize || !!roomSizeError} class="w-full px-2 py-1 border border-gray-200 rounded text-sm" />
          </label>
        {/each}
      </div>
      <p class="text-xs text-gray-500">{$t(roomSize.clear ? 'roomProperties.sizeEdgeHelp' : 'roomProperties.sizeHelp')} {$t('wallProperties.entryHelp', { unit: unitLabel() })}</p>
      <label class="block">
        <span class="text-xs text-gray-500">{$t('roomProperties.anchor')}</span>
        <select bind:value={roomAnchor} class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
          {#each ROOM_ANCHORS as anchor}<option value={anchor}>{$t(roomAnchorLabels[anchor])}</option>{/each}
        </select>
      </label>
      <p class="text-xs text-gray-500">{$t('roomProperties.sizeJoinedHelp')}</p>
      {#if invalidRoomSize || roomSizeError}<p role="alert" class="text-xs text-red-700">{invalidRoomSize ? $t('roomProperties.sizeMinimum') : wallEditingMessage(roomSizeError ?? '', $locale)}</p>{/if}
      <p role="status" class="text-xs text-gray-600" class:hidden={!roomSizeAnnouncement}>{roomSizeAnnouncement}</p>
    </div>
    <!-- Divide the room in two with a wall through the middle (#217). -->
    <div role="group" aria-labelledby="room-divide-label" data-room-divide>
      <span id="room-divide-label" class="text-xs text-gray-500 mb-1 block">{$t('roomProperties.divide')}</span>
      <div class="grid grid-cols-2 gap-2">
        {#each [['across', 'roomProperties.divideAcross'], ['along', 'roomProperties.divideAlong']] as const as [direction, label] (direction)}
          <button type="button" class="px-2 py-1.5 border border-gray-200 rounded text-sm text-gray-700 hover:bg-gray-50" onclick={() => onDivideRoom(direction)}>{$t(label)}</button>
        {/each}
      </div>
    </div>
  {/if}
  <!-- Room Color -->
  <label class="flex items-center gap-2 text-sm text-gray-700">
    <input type="checkbox" checked={selectedRoom.floorOpening ?? false}
      onchange={(e) => { if (selectedRoom) updateRoom(selectedRoom.id, { floorOpening: e.currentTarget.checked }); }} />
    {$t('roomProperties.opening')}
  </label>
  <p class="text-xs text-gray-500">{$t('roomProperties.openingHelp')}</p>
  <!-- Paint the room: every wall side facing it takes this colour, unless that side has its own (#26). -->
  <div data-room-wall-color role="group" aria-labelledby="room-wall-color-label">
    <span id="room-wall-color-label" class="text-xs text-gray-500 mb-1.5 block">{$t('roomProperties.wallColor')}</span>
    <div class="grid grid-cols-6 gap-1.5 mb-2">
      {#each wallColors as wc (wc.id)}
        <button
          class="w-7 h-7 rounded-md border-2 hover:border-gray-300 transition-colors {selectedRoom.wallColor === wc.color ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
          style="background-color: {wc.color}"
          title={$t(wallMaterialLabels[wc.id])}
          aria-pressed={selectedRoom.wallColor === wc.color}
          onclick={() => onRoomWallColor(wc.color)}
        ></button>
      {/each}
    </div>
    <div class="flex items-center gap-2">
      <span class="text-xs text-gray-500">{$t('furnitureProperties.custom')}</span>
      <input type="color" aria-label={$t('roomProperties.wallColor')} value={selectedRoom.wallColor ?? '#ffffff'} oninput={(e) => onRoomWallColor((e.target as HTMLInputElement).value)} class="w-8 h-6 rounded border border-gray-200 cursor-pointer" />
      {#if selectedRoom.wallColor}
        <button class="text-xs text-gray-500 underline hover:text-gray-700" onclick={() => onRoomWallColor(undefined)}>{$t('roomProperties.wallColorNone')}</button>
      {/if}
    </div>
  </div>
  <RoomFloorPanel room={selectedRoom} onchange={onRoomChange} />
</div>

