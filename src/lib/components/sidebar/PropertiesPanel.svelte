<script lang="ts">
  // The properties of the selected element. Each kind of element has its own file in ./properties;
  // this file only works out what is selected and stacks the shared blocks around it.
  import { commitOnLeave } from '$lib/utils/commitOnLeave';
  import { t } from '$lib/i18n';
  import { statedRoomAreas } from '$lib/utils/statedRoomArea';
  import { resolveRoomGeometry } from '$lib/utils/roomDetection';
  import { onDestroy } from 'svelte';
  import ItemDetailsPanel from './ItemDetailsPanel.svelte';
  import type { DetailTarget, Floor, Room } from '$lib/models/types';
  import { currentProject, activeFloor, selectedElementId, selectedRoomId, detectedRoomsStore } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { propertiesInUse } from '$lib/stores/panelState';
  import PropertiesPin from './PropertiesPin.svelte'; import HostLinksBlock from './HostLinksBlock.svelte';
  import { viewOnly } from '$lib/stores/viewOnly';
  import { northArrowSelected } from '$lib/stores/northArrow';
  import NorthControls from './NorthControls.svelte';
  import WallProperties from './properties/WallProperties.svelte';
  import DoorProperties from './properties/DoorProperties.svelte';
  import WindowProperties from './properties/WindowProperties.svelte';
  import FurnitureProperties from './properties/FurnitureProperties.svelte';
  import RoomProperties from './properties/RoomProperties.svelte';
  import SymbolProperties from './properties/SymbolProperties.svelte';
  import StairProperties from './properties/StairProperties.svelte';
  import ColumnProperties from './properties/ColumnProperties.svelte';
  import TextProperties from './properties/TextProperties.svelte';
  import BackgroundImageProperties from './properties/BackgroundImageProperties.svelte';
  import RoofProperties from './properties/RoofProperties.svelte'; import { selectedRoof } from '$lib/stores/roofs';

  let floor = $state<Floor | null>(null);
  let selId: string | null = $state(null);
  let selRoomId: string | null = $state(null);
  let detectedRooms: Room[] = $state([]);

  onDestroy(activeFloor.subscribe((f) => { floor = f; }));
  onDestroy(selectedElementId.subscribe((id) => { selId = id; }));
  onDestroy(selectedRoomId.subscribe((id) => { selRoomId = id; }));
  onDestroy(detectedRoomsStore.subscribe((rooms) => { detectedRooms = rooms; }));

  let { is3D = false }: { is3D?: boolean } = $props();
  // Kept here so the wall's Interior/Exterior tab stays put while other elements are selected in between.
  let wallSideTab = $state<'interior' | 'exterior'>('interior');
  let selectedWall = $derived(floor?.walls?.find(w => w.id === selId) ?? null);
  let selectedDoor = $derived(floor?.doors?.find(d => d.id === selId) ?? null);
  let selectedWindow = $derived(floor?.windows?.find(w => w.id === selId) ?? null);
  let selectedFurniture = $derived(floor?.furniture?.find(f => f.id === selId) ?? null);
  let selectedStair = $derived(floor?.stairs?.find(s => s.id === selId) ?? null);
  let selectedColumn = $derived(floor?.columns?.find(c => c.id === selId) ?? null);
  let selectedTextAnnotation = $derived(floor?.textAnnotations?.find(t => t.id === selId) ?? null);
  let selectedEntourage = $derived(floor?.entourage?.find(en => en.id === selId) ?? null);
  let hasBgImage = $derived(!!floor?.backgroundImage);
  let roomFaces = $derived(floor && selRoomId ? resolveRoomGeometry(floor, detectedRooms) : []);
  let selectedRoom = $derived(floor && selRoomId
    ? statedRoomAreas(roomFaces, floor.walls, $projectSettings.wallMeasureMode).find(r => r.id === selRoomId) ?? null
    : null);
  let selectedRoomPolygon = $derived(selectedRoom ? roomFaces.find(face => face.room.id === selRoomId)?.polygon ?? null : null);

  let detailTarget = $derived.by((): DetailTarget | null => {
    if (!floor) return null;
    for (const [kind, item] of [['walls', selectedWall], ['doors', selectedDoor], ['windows', selectedWindow], ['furniture', selectedFurniture], ['rooms', selectedRoom]] as const) {
      if (item) return { floorId: floor.id, kind, id: item.id };
    }
    return null;
  });

  // The north arrow belongs to the project, not to a floor; it is selected on the 2D plan only.
  let northSelected = $derived(!is3D && $northArrowSelected && !!$currentProject?.north);
  let hasSelection = $derived(!!selectedWall || !!selectedDoor || !!selectedWindow || !!selectedFurniture || !!selectedRoom || !!selectedStair || !!selectedColumn || !!selectedTextAnnotation || !!selectedEntourage || northSelected || !!$selectedRoof || (!is3D && hasBgImage));
  // The tab that brings this panel back (PropertiesTab) shows while this is false.
  $effect(() => { propertiesInUse.set(hasSelection); });
</script>

<!-- Right sidebar on md+; slides up as a bottom sheet on phones -->
<div data-plan-properties {@attach commitOnLeave} class="{is3D ? 'w-80' : 'w-64'} shrink-0 bg-white border-l border-gray-200 flex flex-col overflow-y-auto p-3 fixed md:static right-0 top-12 bottom-9 z-40 shadow-lg max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:w-full max-md:max-h-[45vh] max-md:border-l-0 max-md:border-t max-md:rounded-t-xl max-md:shadow-2xl" class:hidden={!hasSelection}>
  <!-- Pin: keep the panel open, also with nothing selected (#135). -->
  <div class="max-md:hidden flex items-center justify-end gap-1 -mt-1 -mr-1 mb-1">
    <PropertiesPin />
  </div><HostLinksBlock elementId={selectedRoom?.id ?? selId} />
  <!-- Look (stores/viewOnly.ts): the details can be read, not changed. One fieldset turns every control off. -->
  {#if $viewOnly}<p data-look-note class="mb-2 rounded bg-gray-100 px-2 py-1 text-xs text-gray-600">{$t('lookEdit.readOnly')}</p>{/if}
  <fieldset disabled={$viewOnly} class="m-0 min-w-0 border-0 p-0">
  {#if selectedWall && floor}
    <WallProperties {selectedWall} {floor} bind:wallSideTab />
  {:else if selectedDoor && floor}
    <DoorProperties {selectedDoor} {floor} {is3D} />
  {:else if selectedWindow && floor}
    <WindowProperties {selectedWindow} {floor} {is3D} />
  {:else if selectedFurniture && floor}
    <FurnitureProperties {selectedFurniture} {floor} />
  {:else if selectedRoom && floor}
    <RoomProperties {selectedRoom} {floor} {selectedRoomPolygon} />
  {:else if selectedEntourage}
    <SymbolProperties {selectedEntourage} />
  {:else if selectedStair}
    <StairProperties {selectedStair} />
  {:else if selectedColumn}
    <ColumnProperties {selectedColumn} />
  {:else if selectedTextAnnotation}
    <TextProperties {selectedTextAnnotation} />
  {:else if $selectedRoof}
    <RoofProperties />
  {:else if northSelected}
    <h3 class="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
      <span class="w-6 h-6 bg-gray-200 rounded flex items-center justify-center text-xs font-bold" aria-hidden="true">N</span>
      {$t('north.heading')}
    </h3>
    <NorthControls idPrefix="properties-north" />
  {/if}

  {#if detailTarget}
    {#key `${detailTarget.floorId}:${detailTarget.kind}:${detailTarget.id}`}
      <ItemDetailsPanel target={detailTarget} />
    {/key}
  {/if}

  <!-- Background Image Controls (always show when bg image exists) -->
  {#if hasBgImage && floor?.backgroundImage}
    <BackgroundImageProperties image={floor.backgroundImage} {is3D} />
  {/if}
  </fieldset>
</div>
