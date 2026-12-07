<script lang="ts">
  /**
   * Elements: one list for what the plan holds and what it shows (#193). Each group and kind has a
   * tick that shows or hides it, in 2D, 3D and exports, and an arrow that opens it down to the single
   * wall, door or chair, which a click selects. It replaces the separate Layers menu (#24, #130).
   */
  import { t, locale, type TranslationKey } from '$lib/i18n';
  import { furnitureName, customModelName } from '$lib/i18n/furnitureNames';
  import { entourageLabels } from '$lib/i18n/entourageLabels';
  import { itemDetailLabels } from '$lib/i18n/itemDetailLabels';
  import { currentProject, activeFloor, selectedElementId, selectedElementIds, selectedRoomId, detectedRoomsStore, layerVisibility, serviceLineLayers, removeStaleRooms } from '$lib/stores/project';
  import { getCatalogItem } from '$lib/utils/furnitureCatalog';
  import { getEntourageDef } from '$lib/utils/entourageCatalog';
  import { SERVICE_LINE_KINDS, SERVICE_LINE_COLORS } from '$lib/utils/serviceLines';
  import type { Point, Wall, ServiceLineKind } from '$lib/models/types';
  import { getRoomPolygon, staleRooms } from '$lib/utils/roomDetection';
  import { getFloorBelow } from '$lib/utils/floors';
  import { planPlaces } from '$lib/utils/layerPlaces';
  import { projectSettings, formatArea, formatLength } from '$lib/stores/settings';
  import { catalogCategoryLabels } from '$lib/i18n/catalogCategories';
  import ElementsTick from './ElementsTick.svelte';

  let { onclose }: { onclose?: () => void } = $props();

  type Layers = typeof $layerVisibility;
  type Item = { id: string; label: string; icon: string; place?: string; aria?: string };
  /** A kind of element: its tick, and its items (furniture also in sub-groups by kind). */
  interface Kind {
    key: string;
    label: string;
    icon?: string;
    /** Spoken name of the tick, where it differs from the label. */
    tickLabel?: string;
    color?: string;
    shown: boolean;
    show: (on: boolean) => void;
    disabled?: boolean;
    /** Kinds without single parts (automatic dimensions, the floor below) have no items. */
    items?: Item[];
    groups?: { key: string; label: string; items: Item[] }[];
    /** What a click on an item selects. */
    pick?: (id: string) => void;
  }
  interface Group { key: string; label: string; kinds: Kind[] }

  /**
   * Which rows are open, remembered in this browser. Groups start open, so every tick shows at once;
   * kinds start folded, so a long plan does not flood the panel; furniture sub-groups start open.
   */
  const OPEN_KEY = 'o3d_elements_open';
  function readOpen(): Record<string, boolean> {
    try {
      const value = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }
  let open: Record<string, boolean> = $state(readOpen());
  const isOpen = (key: string) => open[key] ?? (key.startsWith('group:') || key.startsWith('furniture:'));
  function toggleOpen(key: string) {
    open[key] = !isOpen(key);
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(open)); } catch { /* the choice still holds for this session */ }
  }

  const floor = $derived($activeFloor);
  const setLayer = (key: keyof Layers) => (on: boolean) => layerVisibility.update(v => ({ ...v, [key]: on }));
  const setLine = (kind: ServiceLineKind) => (on: boolean) => serviceLineLayers.update(v => ({ ...v, [kind]: on }));

  function pickElement(id: string, layer: () => void) {
    layer();
    selectedElementIds.set(new Set());
    selectedRoomId.set(null);
    selectedElementId.set(id);
  }
  function pickRoom(id: string) {
    selectedElementId.set(null);
    selectedElementIds.set(new Set());
    selectedRoomId.set(id);
  }

  /** Saved rooms the plan no longer uses: listed apart, with one button to remove them. */
  const stale = $derived(floor ? staleRooms(floor) : []);
  const rooms = $derived.by(() => {
    const leftOver = new Set(stale.map(room => room.id));
    const result = new Map((floor?.rooms ?? []).filter(room => !leftOver.has(room.id)).map(room => [room.id, room]));
    for (const room of $detectedRoomsStore) result.set(room.id, room);
    return [...result.values()];
  });

  /** A room's name, else its type, else nothing: what the list calls it. */
  function roomName(room: { name?: string; details?: { roomType?: string | null } }): string | null {
    if (room.name?.trim()) return room.name.trim();
    const key = room.details?.roomType ? itemDetailLabels[room.details.roomType] : undefined;
    return key ? $t(key) : null;
  }

  const places = $derived.by(() => {
    if (!floor) return null;
    const walls = floor.walls;
    return planPlaces(walls, rooms.flatMap(room => {
      const name = roomName(room);
      return name ? [{ name, polygon: getRoomPolygon(room, walls) }] : [];
    }));
  });
  const length = (cm: number) => formatLength(cm, $projectSettings.units);
  /** "Kitchen", or "between Hall and Kitchen". */
  function beside(names: string[]): string | null {
    if (names.length >= 2) return $t('layers.between', { a: names[0], b: names[1] });
    return names[0] ?? null;
  }
  const inRoom = (p: Point) => { const room = places?.roomAt(p); return room ? $t('layers.inRoom', { room }) : undefined; };
  const join = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(', ');
  function wallPlace(w: Wall): string {
    const side = places?.side(w);
    return join([side ? $t(`layers.side.${side}`) : null, length(Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y)), beside(places?.roomsBeside(w) ?? [])]);
  }
  function openingPlace(o: { wallId: string; position: number; width: number }): string {
    const wall = floor?.walls.find(w => w.id === o.wallId);
    return join([length(o.width), wall ? beside(places?.roomsBeside(wall, o.position) ?? []) : null]);
  }

  /** A kind backed by one layer switch: picking an item shows the layer first. */
  function layerKind(key: keyof Layers, label: TranslationKey, icon: string, items: Item[] | undefined, extra: Partial<Kind> = {}): Kind {
    const show = setLayer(key);
    return { key, label: $t(label), icon, shown: $layerVisibility[key], show, items, pick: id => pickElement(id, () => { if (!$layerVisibility[key]) show(true); }), ...extra };
  }

  const groups: Group[] = $derived.by(() => {
    if (!floor) return [];
    const f = floor;

    const furnitureGroups = new Map<string, { key: string; label: string; items: Item[] }>();
    const furnitureItems = f.furniture.map((fi) => {
      const cat = getCatalogItem(fi.catalogId);
      const item = { id: fi.id, label: fi.name || (customModelName(fi, $currentProject) ?? furnitureName(fi.catalogId, $locale)), icon: cat?.icon ?? '📦', place: inRoom(fi.position) };
      const group = cat?.category ?? 'Imported';
      if (!furnitureGroups.has(group)) {
        const labelKey = catalogCategoryLabels[group];
        furnitureGroups.set(group, { key: `furniture:${group}`, label: labelKey ? $t(labelKey) : group, items: [] });
      }
      furnitureGroups.get(group)!.items.push(item);
      return item;
    });

    const below = getFloorBelow($currentProject);
    const lineKinds = SERVICE_LINE_KINDS.filter(kind => f.serviceLines?.some(line => line.kind === kind));

    return [
      { key: 'plan', label: $t('elements.groupPlan'), kinds: [
        layerKind('walls', 'layers.walls', '🧱', f.walls.map((w, i) => ({ id: w.id, label: $t('layers.wall', { number: i + 1 }), icon: '─', place: wallPlace(w) }))),
        layerKind('doors', 'layers.doors', '🚪', f.doors.map((d, i) => ({ id: d.id, label: $t('layers.door', { type: $t(`layers.value.${d.type}`), number: i + 1 }), icon: '🚪', place: openingPlace(d) }))),
        layerKind('windows', 'layers.windows', '🪟', f.windows.map((w, i) => ({ id: w.id, label: $t('layers.window', { type: $t(`layers.value.${w.type}`), number: i + 1 }), icon: '🪟', place: openingPlace(w) }))),
        layerKind('stairs', 'layers.stairs', '🪜', (f.stairs ?? []).map((s, i) => ({ id: s.id, label: $t('layers.stair', { number: i + 1, direction: $t(`layers.value.${s.direction}`) }), icon: '🪜', place: inRoom(s.position) }))),
        layerKind('columns', 'layers.columns', '🏛️', (f.columns ?? []).map((c, i) => ({ id: c.id, label: $t('layers.column', { shape: $t(`layers.value.${c.shape}`), number: i + 1 }), icon: '🏛️', place: inRoom(c.position) }))),
      ] },
      // The rooms' tick shows their names and areas on the plan; the floors belong to the walls.
      { key: 'rooms', label: $t('layers.rooms'), kinds: [
        layerKind('roomLabels', 'layers.rooms', '🏠', rooms.map(room => ({ id: room.id, label: roomName(room) || $t('layers.unnamed'), aria: $t('layers.selectRoom', { name: roomName(room) || $t('layers.unnamed') }), icon: '', place: room.area > 0 ? formatArea(room.area, $projectSettings.units) : undefined })),
          { key: 'rooms', tickLabel: $t('layerVisibility.roomLabels'), pick: pickRoom }),
      ] },
      { key: 'objects', label: $t('elements.groupObjects'), kinds: [
        layerKind('furniture', 'layers.furniture', '🪑', furnitureItems, { groups: [...furnitureGroups.values()].sort((a, b) => a.label.localeCompare(b.label, $locale)) }),
        layerKind('entourage', 'layers.entourage', '🌳', (f.entourage ?? []).map((en, i) => ({ id: en.id, label: entourageLabels[en.defId] ? $t(entourageLabels[en.defId]) : getEntourageDef(en.defId)?.name ?? $t('layers.custom', { number: i + 1 }), icon: '🌳' }))),
      ] },
      { key: 'helpers', label: $t('elements.groupHelpers'), kinds: [
        { key: 'automaticDimensions', label: $t('layerVisibility.automaticDimensions'), shown: $projectSettings.showDimensions, show: on => projectSettings.update(s => ({ ...s, showDimensions: on })) },
        layerKind('annotations', 'layers.annotations', '📏', (f.annotations ?? []).map((a, i) => ({ id: a.id, label: $t('layers.annotation', { number: i + 1, label: a.label || `${Math.round(Math.hypot(a.x2 - a.x1, a.y2 - a.y1))} cm` }), icon: '📏' })),
          { tickLabel: $t('layerVisibility.dimensions') }),
        layerKind('measurements', 'layers.measurements', '📐', (f.measurements ?? []).map((m, i) => ({ id: m.id, label: $t('layers.measurement', { number: i + 1, distance: Math.round(Math.hypot(m.x2 - m.x1, m.y2 - m.y1)) }), icon: '📐' }))),
        layerKind('guides', 'layers.guides', '📏', (f.guides ?? []).map((g, i) => ({ id: g.id, label: $t('layers.guide', { orientation: $t(`layers.value.${g.orientation}`), number: i + 1 }), icon: g.orientation === 'horizontal' ? '─' : '│' }))),
        layerKind('textAnnotations', 'layers.textAnnotations', 'T', (f.textAnnotations ?? []).map((note, i) => ({ id: note.id, label: $t('layers.note', { number: i + 1, text: note.text.trim().replace(/\s+/g, ' ') || $t('layers.emptyNote') }), icon: 'T' }))),
        layerKind('floorBelow', below ? 'layerVisibility.belowNamed' : 'layerVisibility.below', '', undefined, {
          label: below ? $t('layerVisibility.belowNamed', { name: below.name }) : $t('layerVisibility.below'),
          disabled: !below,
        }),
      ] },
      { key: 'lines', label: $t('serviceLines.layers'), kinds: lineKinds.map(kind => {
        const show = setLine(kind);
        return {
          key: `line:${kind}`, label: $t(`serviceLines.kind.${kind}` as TranslationKey), color: SERVICE_LINE_COLORS[kind],
          shown: $serviceLineLayers[kind], show,
          items: (f.serviceLines ?? []).filter(line => line.kind === kind).map((line, i) => ({ id: line.id, label: `${$t(`serviceLines.kind.${kind}` as TranslationKey)} ${i + 1}`, icon: '' })),
          pick: id => pickElement(id, () => { if (!$serviceLineLayers[kind]) show(true); }),
        } satisfies Kind;
      }) },
    ];
  });

  /** How many parts a group holds, for its row. */
  const count = (kinds: Kind[]) => kinds.reduce((sum, kind) => sum + (kind.items?.length ?? 0), 0);
  const tickable = (kinds: Kind[]) => kinds.filter(kind => !kind.disabled);
  /** A group's tick: on when all its kinds show, mixed when some do. */
  const groupState = (kinds: Kind[]) => {
    const live = tickable(kinds);
    const on = live.filter(kind => kind.shown).length;
    return { checked: live.length > 0 && on === live.length, mixed: on > 0 && on < live.length };
  };
  function showGroup(kinds: Kind[]) {
    const { checked } = groupState(kinds);
    for (const kind of tickable(kinds)) kind.show(!checked);
  }
</script>

<!-- Keep the list above the 45vh phone properties sheet, with room for the 3rem toolbar. -->
<div data-elements-panel class="w-60 bg-white border-l border-gray-200 flex flex-col overflow-hidden text-xs select-none {($selectedElementId || $selectedRoomId || floor?.backgroundImage) ? 'max-md:max-h-[calc(55vh-3rem)]' : ''}">
  <div class="shrink-0 px-3 py-2 border-b border-gray-100 font-semibold text-gray-700 text-sm flex items-center gap-1.5">
    <span class="flex-1">{$t('elements.title')}</span>
    {#if onclose}
      <button class="w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100 font-normal" onclick={onclose} title={$t('elements.close')} aria-label={$t('elements.close')}>✕</button>
    {/if}
  </div>
  <div class="flex-1 min-h-0 overflow-y-auto py-1">
    {#each groups as group (group.key)}
      {@const state = groupState(group.kinds)}
      {@const single = group.kinds.length === 1 && group.key === 'rooms'}
      <div class="border-b border-gray-50 pb-1" data-elements-group={group.key}>
        <div class="flex items-center gap-1 px-2 py-1">
          {#if single}
            {@const kind = group.kinds[0]}
            <ElementsTick label={kind.tickLabel ?? kind.label} checked={kind.shown} onchange={kind.show} />
            <button class="flex-1 flex items-center gap-1.5 text-left font-semibold text-gray-800 hover:bg-gray-50 rounded px-1 py-0.5" onclick={() => toggleOpen(kind.key)} aria-expanded={isOpen(kind.key)}>
              <span class="flex-1">{group.label}</span>
              <span class="text-gray-400 font-normal">{kind.items?.length ?? 0}</span>
              <span aria-hidden="true" class="text-[10px] text-gray-400 w-3 text-center">{isOpen(kind.key) ? '▾' : '▸'}</span>
            </button>
          {:else}
            <ElementsTick label={group.label} checked={state.checked} mixed={state.mixed} disabled={tickable(group.kinds).length === 0} onchange={() => showGroup(group.kinds)} />
            <button class="flex-1 flex items-center gap-1.5 text-left font-semibold text-gray-800 hover:bg-gray-50 rounded px-1 py-0.5" onclick={() => toggleOpen(`group:${group.key}`)} aria-expanded={isOpen(`group:${group.key}`)}>
              <span class="flex-1">{group.label}</span>
              <span class="text-gray-400 font-normal">{count(group.kinds)}</span>
              <span aria-hidden="true" class="text-[10px] text-gray-400 w-3 text-center">{isOpen(`group:${group.key}`) ? '▾' : '▸'}</span>
            </button>
          {/if}
        </div>

        {#snippet itemButton(item: Item, kind: Kind, indent: string)}
          <button
            class="w-full flex items-center gap-1.5 {indent} pr-2 py-1 hover:bg-blue-50 text-left transition-colors"
            class:bg-blue-100={$selectedElementId === item.id || $selectedRoomId === item.id}
            class:text-blue-700={$selectedElementId === item.id || $selectedRoomId === item.id}
            class:opacity-40={!kind.shown}
            onclick={() => kind.pick?.(item.id)}
            title={item.place || undefined}
            aria-label={item.aria}
            aria-describedby={item.place ? `layer-place-${item.id}` : undefined}
          >
            {#if item.icon}<span class="text-[10px]">{item.icon}</span>{/if}
            <span class="truncate flex-1">{item.label}</span>
          </button>
          {#if item.place}<span id="layer-place-{item.id}" class="sr-only" data-layer-place>{item.place}</span>{/if}
        {/snippet}

        {#if single}
          {@const kind = group.kinds[0]}
          {#if isOpen(kind.key)}
            {#each kind.items ?? [] as item (item.id)}{@render itemButton(item, kind, 'pl-9')}{/each}
            {#if stale.length}
              <div class="pl-9 pr-2 py-1" data-stale-rooms role="note">
                <p class="text-gray-600">{$t('layers.staleRooms', { names: stale.map(room => roomName(room) || $t('layers.unnamed')).join(', ') })}</p>
                <button onclick={removeStaleRooms} class="mt-1 rounded border border-gray-300 px-2 py-0.5 text-gray-700 hover:bg-gray-50">{$t('layers.removeStaleRooms')}</button>
              </div>
            {/if}
          {/if}
        {:else if isOpen(`group:${group.key}`)}
          {#if group.kinds.length === 0}
            <div class="pl-9 pr-2 py-1 text-gray-400 italic">{$t('layers.empty')}</div>
          {/if}
          <!-- A kind with nothing on this floor stays out of the way; it appears with its first part. -->
          {#each group.kinds.filter(kind => !kind.items || kind.items.length > 0) as kind (kind.key)}
            <div class="flex items-center gap-1 pl-5 pr-2 py-0.5">
              <ElementsTick label={kind.tickLabel ?? kind.label} checked={kind.shown} disabled={kind.disabled} onchange={kind.show} />
              {#if kind.items}
                <button class="flex-1 flex items-center gap-1.5 text-left text-gray-700 hover:bg-gray-50 rounded px-1 py-0.5" onclick={() => toggleOpen(kind.key)} aria-expanded={isOpen(kind.key)}>
                  {#if kind.icon}<span aria-hidden="true">{kind.icon}</span>{/if}
                  {#if kind.color}<span class="w-2.5 h-2.5 rounded-full" style="background: {kind.color}" aria-hidden="true"></span>{/if}
                  <span class="flex-1">{kind.label}</span>
                  <span class="text-gray-400">{kind.items.length}</span>
                  <span aria-hidden="true" class="text-[10px] text-gray-400 w-3 text-center">{isOpen(kind.key) ? '▾' : '▸'}</span>
                </button>
              {:else}
                <span class="flex-1 px-1 py-0.5 text-gray-700" class:opacity-40={kind.disabled} aria-hidden="true">{kind.label}</span>
              {/if}
            </div>
            {#if kind.items && isOpen(kind.key)}
              {#if kind.groups}
                {#each kind.groups as sub (sub.key)}
                  <button class="w-full flex items-center gap-1.5 pl-12 pr-2 py-1 hover:bg-gray-50 text-left text-gray-600" onclick={() => toggleOpen(sub.key)} aria-expanded={isOpen(sub.key)}>
                    <span class="flex-1">{sub.label}</span>
                    <span class="text-gray-400">{sub.items.length}</span>
                    <span aria-hidden="true" class="text-[10px] text-gray-400 w-3 text-center">{isOpen(sub.key) ? '▾' : '▸'}</span>
                  </button>
                  {#if isOpen(sub.key)}
                    {#each sub.items as item (item.id)}{@render itemButton(item, kind, 'pl-14')}{/each}
                  {/if}
                {/each}
              {:else}
                {#each kind.items as item (item.id)}{@render itemButton(item, kind, 'pl-12')}{/each}
              {/if}
              {#if kind.items.length === 0}
                <div class="pl-12 pr-2 py-1 text-gray-300 italic">{$t('layers.empty')}</div>
              {/if}
            {/if}
          {/each}
        {/if}
      </div>
    {/each}
  </div>
</div>
